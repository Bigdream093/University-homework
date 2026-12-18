import {
  assert,
  assignment,
  call,
  db,
  fixture,
  group,
  lockGroups,
  row,
  test,
  user,
} from '../../_shared/test/_support/business-boundaries.js'

test('invalid group publication leaves draft and lock unchanged, including failed create', async () => {
  const f = await fixture(),
    g = await group(f)
  await lockGroups(f.teacher, f.course.id)
  const beforeCount = db.prepare('SELECT count(*) n FROM assignments').get().n
  await call(
    f.teacher,
    'post',
    `/courses/${f.course.id}/assignments`,
    {
      assignment_summary: '作业任务说明',
      title: '直接发布失败',
      roster: [],
      roster_version: (
        await call(f.teacher, 'get', '/courses/' + f.course.id + '/assignment-roster')
      ).version,
      work_mode: 'group',
      status: 'published',
    },
    400,
  )
  assert.equal(db.prepare('SELECT count(*) n FROM assignments').get().n, beforeCount)
  for (const invalid of ['missing', 'empty', 'submitter', 'unenrolled']) {
    const a = await assignment(f, { work_mode: 'group', status: 'draft' })
    if (invalid === 'missing')
      db.prepare('DELETE FROM assignment_groups WHERE assignment_id=?').run(a.id)
    else {
      await call(f.teacher, 'post', `/assignments/${a.id}/groups/snapshot`, {
        group_ids: [g.id],
      })
      const snapshot = db
        .prepare('SELECT id FROM assignment_groups WHERE assignment_id=?')
        .get(a.id)
      if (invalid === 'empty')
        db.prepare('DELETE FROM assignment_group_members WHERE assignment_group_id=?').run(
          snapshot.id,
        )
      if (invalid === 'submitter')
        db.prepare('UPDATE assignment_groups SET submitter_id=? WHERE id=?').run(
          f.teacher.id,
          snapshot.id,
        )
      if (invalid === 'unenrolled')
        db.prepare('DELETE FROM course_students WHERE course_id=? AND student_id=?').run(
          f.course.id,
          f.student.id,
        )
    }
    const before = row('assignments', a.id)
    await call(f.teacher, 'post', `/assignments/${a.id}/publish`, {}, 400)
    assert.deepEqual(row('assignments', a.id), before, invalid)
  }
})

test('snapshot replacement rolls back deleted and newly inserted groups on foreign group', async () => {
  const f = await fixture(),
    other = await fixture()
  const g = await group(f),
    foreign = await group(other)
  await lockGroups(f.teacher, f.course.id)
  const a = await assignment(f, { work_mode: 'group', status: 'draft' })
  await call(f.teacher, 'post', `/assignments/${a.id}/groups/snapshot`, {
    group_ids: [g.id],
  })
  const readSnapshot = () => ({
    groups: db
      .prepare('SELECT * FROM assignment_groups WHERE assignment_id=? ORDER BY id')
      .all(a.id),
    members: db
      .prepare('SELECT * FROM assignment_group_members WHERE assignment_id=? ORDER BY student_id')
      .all(a.id),
  })
  const before = readSnapshot()
  await call(
    f.teacher,
    'post',
    `/assignments/${a.id}/groups/snapshot`,
    { group_ids: [g.id, foreign.id] },
    400,
  )
  assert.deepEqual(readSnapshot(), before)
  const { saveGroupSnapshot } = await import('../server/groupSnapshots.js')
  assert.throws(() => saveGroupSnapshot(a.id, f.teacher, [g.id, foreign.id]), {
    status: 400,
  })
  assert.deepEqual(readSnapshot(), before)
})

test('作业快照拒绝无效提交人，发布后冻结名单', async () => {
  const { saveGroupSnapshot, setGroupSubmitter } = await import('../server/groupSnapshots.js')
  const { publishAssignment } = await import('../server/assignmentWrites.js')
  const f = await fixture(),
    g = await group(f)
  const inactive = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    f.course.id,
    inactive.id,
  )
  db.prepare("UPDATE users SET status='disabled' WHERE id=?").run(inactive.id)
  await lockGroups(f.teacher, f.course.id)
  const a = await assignment(f, { work_mode: 'group', status: 'draft' })
  saveGroupSnapshot(a.id, f.teacher, [g.id])
  const snapshot = db.prepare('SELECT * FROM assignment_groups WHERE assignment_id=?').get(a.id)
  assert.throws(() => setGroupSubmitter(snapshot.id, f.teacher, inactive.id), {
    status: 400,
  })
  setGroupSubmitter(snapshot.id, f.teacher, f.student.id)
  publishAssignment(a.id, f.teacher)
  assert.throws(() => saveGroupSnapshot(a.id, f.teacher, [g.id]), { status: 400 })
  db.prepare('DELETE FROM course_students WHERE course_id=? AND student_id=?').run(
    f.course.id,
    f.student.id,
  )
  assert.throws(() => setGroupSubmitter(snapshot.id, f.teacher, f.student.id), {
    status: 400,
  })
})

test('作业分组独立调整、整班校验、版本冲突与发布后锁定', async () => {
  const f = await fixture(),
    second = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    f.course.id,
    second.id,
  )
  const base = '/courses/' + f.course.id
  const ids = [f.student.id, second.id]
  const g = await call(
    f.teacher,
    'post',
    base + '/groups',
    { name: '原组', member_ids: ids, leader_id: ids[0] },
    201,
  )
  const body = { title: '独立名单', assignment_summary: '测试', work_mode: 'group' }
  await call(f.teacher, 'post', base + '/assignments', body, 409)
  await lockGroups(f.teacher, f.course.id)
  const { version } = await call(f.teacher, 'get', base + '/assignment-roster')
  const roster = ids.map((id, i) => ({
    name: '分组' + i,
    member_ids: [id],
    leader_id: id,
    submitter_id: id,
  }))
  const data = { ...body, roster, roster_version: version }
  const work = await call(f.teacher, 'post', base + '/assignments', data, 201)
  const url = '/assignments/' + work.id
  for (const bad of [
    [roster[0]],
    [...roster, { ...roster[1], name: '重复学生' }],
    [roster[0], { ...roster[1], member_ids: [] }],
    [roster[0], { ...roster[1], submitter_id: ids[0] }],
  ]) {
    await call(
      f.teacher,
      'put',
      url,
      { ...data, title: '应当回滚', publish: true, roster: bad },
      400,
    )
    assert.equal(row('assignments', work.id).title, body.title)
    assert.equal((await call(f.teacher, 'get', url + '/groups')).length, 2)
  }
  await call(f.teacher, 'put', url, { ...data, publish: true, roster_version: 'stale' }, 409)
  assert.equal(row('assignments', work.id).status, 'draft')
  const published = await call(f.teacher, 'put', url, { ...data, publish: true })
  assert.equal(published.status, 'published')
  assert.equal(published.groups_locked, 1)
  await call(f.teacher, 'put', url, data, 409)
  assert.equal((await call(f.teacher, 'get', base + '/groups'))[0].id, g.id)
  assert.equal((await call(f.teacher, 'get', base + '/groups'))[0].members.length, 2)
  const auto = await call(
    f.teacher,
    'post',
    base + '/assignments',
    { ...body, status: 'published' },
    201,
  )
  assert.equal(
    (await call(f.teacher, 'get', '/assignments/' + auto.id + '/groups'))[0].members.length,
    2,
  )
})

test('同一分组草稿在两个窗口编辑，旧窗口不能覆盖新名单或改回个人作业', async () => {
  const f = await fixture()
  await group(f)
  await lockGroups(f.teacher, f.course.id)
  const base = '/courses/' + f.course.id
  const { version } = await call(f.teacher, 'get', base + '/assignment-roster')
  const draft = await assignment(f, { work_mode: 'group', status: 'draft' })
  const url = '/assignments/' + draft.id
  const [before] = await call(f.teacher, 'get', url + '/groups')
  const body = {
    roster_version: version,
    draft_group_ids: [before.id],
    roster: [
      {
        name: '修订组',
        leader_id: f.student.id,
        submitter_id: f.student.id,
        member_ids: [f.student.id],
      },
    ],
  }
  await call(f.teacher, 'put', url, body)
  await call(f.teacher, 'put', url, { ...body, publish: true }, 409)
  await call(f.teacher, 'put', url, { draft_group_ids: [before.id], work_mode: 'individual' }, 409)
  assert.equal(row('assignments', draft.id).status, 'draft')
  assert.equal((await call(f.teacher, 'get', url + '/groups'))[0].name, '修订组')
})
