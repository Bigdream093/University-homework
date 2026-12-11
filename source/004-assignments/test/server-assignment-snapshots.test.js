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
      work_mode: 'group',
      status: 'published',
    },
    400,
  )
  assert.equal(db.prepare('SELECT count(*) n FROM assignments').get().n, beforeCount)
  for (const invalid of ['missing', 'empty', 'submitter', 'unenrolled']) {
    const a = await assignment(f, { work_mode: 'group', status: 'draft' })
    if (invalid !== 'missing') {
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
  const a = await assignment(f, { work_mode: 'group', status: 'draft' })
  await lockGroups(f.teacher, f.course.id)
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
