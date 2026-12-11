import {
  assert,
  assignment,
  call,
  db,
  fixture,
  group,
  test,
  user,
} from './_support/business-boundaries.js'

test('lock and snapshot readiness reject empty, newly enrolled and inactive rosters', async () => {
  const f = await fixture()
  const url = '/courses/' + f.course.id + '/group-formation'
  const change = (body, status) => call(f.teacher, 'post', url, body, status)
  const eligible = (student, status) =>
    db.prepare('UPDATE users SET status=? WHERE id=?').run(status, student.id)
  eligible(f.student, 'disabled')
  await change({ action: 'open', min_size: 1, max_size: 2 })
  const empty = await change({ action: 'review' })
  assert.match(empty.grouping_issue, /没有有效在课/)
  await change({ action: 'lock' }, 409)
  eligible(f.student, 'active')
  await group(f)
  await change({ action: 'lock' })
  const draft = await assignment(f, { status: 'draft', work_mode: 'group' })
  const snapshot = '/assignments/' + draft.id + '/groups/snapshot'
  await call(f.teacher, 'post', snapshot, {})
  const newcomer = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    f.course.id,
    newcomer.id,
  )
  const missing = await call(f.teacher, 'get', url)
  assert.equal(missing.state, 'locked')
  assert.match(missing.grouping_issue, /还有 1 人未分组/)
  await call(f.teacher, 'post', snapshot, {}, 409)
  eligible(f.student, 'disabled')
  const inactive = await call(f.teacher, 'get', url)
  assert.match(inactive.grouping_issue, /无效或重复/)
  await call(f.teacher, 'post', snapshot, {}, 409)
  const saved = await call(f.teacher, 'get', '/assignments/' + draft.id + '/groups')
  assert.equal(saved.length, 1)
  assert.equal(saved[0].members[0].id, f.student.id)
})
