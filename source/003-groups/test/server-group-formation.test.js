import {
  assert,
  call,
  db,
  fixture,
  group,
  test,
  user,
} from '../../_shared/test/_support/business-boundaries.js'

test('组长停用后小组退出招募，学生无法申请或接受邀请', async () => {
  const f = await fixture()
  const newcomer = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    f.course.id,
    newcomer.id,
  )
  const url = '/courses/' + f.course.id + '/group-formation'
  const original = await group(f)
  await call(f.teacher, 'post', url, { action: 'open', min_size: 1, max_size: 3 })
  await call(f.student, 'post', url, {
    action: 'invite',
    group_id: original.id,
    student_id: newcomer.id,
  })
  const initial = await call(newcomer, 'get', url)
  assert.equal(initial.available[0].id, original.id)
  db.prepare("UPDATE users SET status='disabled' WHERE id=?").run(f.student.id)
  const afterDisable = await call(newcomer, 'get', url)
  assert.equal(afterDisable.available.length, 0)
  await call(newcomer, 'post', url, { action: 'request', group_id: original.id }, 409)
  await call(newcomer, 'post', url, { action: 'accept', request_id: initial.requests[0].id }, 409)
  await call(newcomer, 'post', url, { action: 'reject', request_id: initial.requests[0].id })
})

test('停止组队后拒绝旧页面保存规则，保留最后生效的人数设置', async () => {
  const f = await fixture()
  const url = '/courses/' + f.course.id + '/group-formation'
  const change = (body, status) => call(f.teacher, 'post', url, body, status)
  await change({ action: 'open', min_size: 1, max_size: 4 })
  const updated = await change({ action: 'save_rules', min_size: 1, max_size: 3 })
  assert.equal(updated.max_size, 3)
  await change({ action: 'review' })
  await change({ action: 'save_rules', min_size: 1, max_size: 2 }, 409)
  const stopped = await call(f.teacher, 'get', url)
  assert.equal(stopped.state, 'review')
  assert.equal(stopped.max_size, 3)
})
