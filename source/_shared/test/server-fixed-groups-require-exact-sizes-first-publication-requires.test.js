import {
  assert,
  assignment,
  call,
  db,
  fixture,
  lockGroups,
  row,
  test,
  user,
} from './_support/business-boundaries.js'

test('fixed groups require exact sizes and a first publication requires the current locked roster', async () => {
  const f = await fixture()
  const classmates = [user('student'), user('student')]
  for (const student of classmates)
    db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
      f.course.id,
      student.id,
    )
  const groupUrl = `/courses/${f.course.id}/groups`
  const formationUrl = `/courses/${f.course.id}/group-formation`
  const first = await call(
    f.teacher,
    'post',
    groupUrl,
    {
      member_ids: [f.student.id, classmates[0].id],
      leader_id: f.student.id,
    },
    201,
  )
  const second = await call(
    f.teacher,
    'post',
    groupUrl,
    {
      member_ids: [classmates[1].id],
      leader_id: classmates[1].id,
    },
    201,
  )
  assert.equal(row('course_groups', first.id).name, '第 1 组')
  assert.equal(row('course_groups', second.id).name, '第 2 组')
  const act = (body, status) => call(f.teacher, 'post', formationUrl, body, status)
  await act({ action: 'open', min_size: 2, max_size: 2 })
  await act({ action: 'review' })
  await act({ action: 'lock', reason: '人数不足' }, 409)
  await lockGroups(f.teacher, f.course.id, 1, 2)
  const draft = await assignment(f, { status: 'draft', work_mode: 'group' })
  const snapshot = `/assignments/${draft.id}/groups/snapshot`
  const publish = `/assignments/${draft.id}/publish`
  await call(f.teacher, 'post', snapshot, {})
  await act({ action: 'open' })
  await call(f.teacher, 'post', publish, {}, 409)
  await call(f.teacher, 'put', `/groups/${second.id}`, {
    name: '资料整理',
    member_ids: [classmates[1].id],
    leader_id: classmates[1].id,
  })
  assert.equal(row('course_groups', second.id).name, '第 2 组 · 资料整理')
  await act({ action: 'review' })
  await act({ action: 'lock' })
  await call(f.teacher, 'post', publish, {}, 409)
  await call(f.teacher, 'post', snapshot, {})
  await call(f.teacher, 'post', publish, {})
  assert.deepEqual(JSON.parse(row('assignments', draft.id).groups_unassigned_json), [])
})

test('草稿可以切换组织方式，清除草稿快照但保留课程小组，发布后锁定', async () => {
  const f = await fixture()
  const group = await call(f.teacher, 'post', '/courses/' + f.course.id + '/groups', {
    name: '设计组',
    member_ids: [f.student.id],
    leader_id: f.student.id,
  }, 201)
  await lockGroups(f.teacher, f.course.id)
  const draft = await assignment(f, { status: 'draft' })
  const url = '/assignments/' + draft.id
  await call(f.teacher, 'put', url, { work_mode: 'group' })
  await call(f.teacher, 'post', url + '/groups/snapshot', {})
  const snapshots = db.prepare('SELECT count(*) n FROM assignment_groups WHERE assignment_id=?')
  assert.equal(snapshots.get(draft.id).n, 1)
  await call(f.teacher, 'put', url, { work_mode: 'individual' })
  assert.equal(snapshots.get(draft.id).n, 0)
  assert.equal(row('course_groups', group.id).name, '第 1 组 · 设计组')
  await call(f.teacher, 'post', url + '/publish')
  await call(f.teacher, 'put', url, { work_mode: 'group' }, 400)
})
