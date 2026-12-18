import {
  app,
  assert,
  assignment,
  call,
  db,
  fixture,
  group,
  jwt,
  request,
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
  const leader = await call(f.student, 'get', url)
  const info = db.prepare('SELECT id,name,username FROM users WHERE id=?')
  assert.deepEqual(leader.ungrouped, [{ ...info.get(newcomer.id) }])
  assert.equal(leader.requests[0].student_username, info.get(newcomer.id).username)
  const initial = await call(newcomer, 'get', url)
  assert.deepEqual(initial.ungrouped, [])
  assert.equal(initial.available[0].leader_name, info.get(f.student.id).name)
  assert.equal(initial.requests[0].leader_name, info.get(f.student.id).name)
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

test('[core-05] 课程组队提醒与指定人提交：只计算本人能处理的邀请和申请，处理后同步归零', async () => {
  const f = await fixture()
  const invited = user('student')
  const applicant = user('student')
  for (const student of [invited, applicant])
    db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
      f.course.id,
      student.id,
    )
  const groupRecord = await group(f)
  const course = '/courses/' + f.course.id
  const formation = course + '/group-formation'
  const counts = async (student) => [
    (await call(student, 'get', course)).pending_group_action_count,
    (await call(student, 'get', '/my/courses')).find((item) => item.id === f.course.id)
      .pending_group_action_count,
    (await call(student, 'get', formation)).pending_action_count,
  ]
  await call(f.teacher, 'post', formation, { action: 'open', min_size: 1, max_size: 4 })
  await call(f.student, 'post', formation, {
    action: 'invite',
    group_id: groupRecord.id,
    student_id: invited.id,
  })
  await call(applicant, 'post', formation, { action: 'request', group_id: groupRecord.id })
  assert.deepEqual(await counts(f.student), [1, 1, 1])
  assert.deepEqual(await counts(invited), [1, 1, 1])
  assert.deepEqual(await counts(applicant), [0, 0, 0])
  const invite = (await call(invited, 'get', formation)).requests[0]
  const rejected = await call(invited, 'post', formation, {
    action: 'reject',
    request_id: invite.id,
  })
  assert.equal(rejected.pending_action_count, 0)
  assert.deepEqual(await counts(invited), [0, 0, 0])
  await call(f.student, 'post', formation, {
    action: 'invite',
    group_id: groupRecord.id,
    student_id: invited.id,
  })
  const secondInvite = (await call(invited, 'get', formation)).requests[0]
  await call(applicant, 'post', formation, { action: 'accept', request_id: secondInvite.id }, 403)
  const accepted = await call(invited, 'post', formation, {
    action: 'accept',
    request_id: secondInvite.id,
  })
  assert.equal(accepted.pending_action_count, 0)
  assert.equal(accepted.own[0].id, groupRecord.id)
  await call(f.teacher, 'post', formation, { action: 'review' })
  assert.deepEqual(await counts(f.student), [0, 0, 0])
  await call(f.teacher, 'delete', course + '/students/' + applicant.id)
  await call(f.teacher, 'post', formation, { action: 'lock' })
  const work = await assignment(f, {
    status: 'draft',
    work_mode: 'group',
    group_submit_policy: 'designated',
  })
  const workUrl = '/assignments/' + work.id
  await call(f.teacher, 'post', workUrl + '/groups/snapshot', { group_ids: [groupRecord.id] })
  await call(f.teacher, 'post', workUrl + '/publish')
  const send = (student) =>
    request(app)
      .post('/api' + workUrl + '/submit')
      .set('Authorization', 'Bearer ' + jwt.sign({ id: student.id }, process.env.JWT_SECRET))
      .attach('file', Buffer.from('group work'), 'work.txt')
  await send(invited).expect(403)
  const submitted = await send(f.student).expect(201)
  assert.ok(submitted.body.receipt_no)
})
