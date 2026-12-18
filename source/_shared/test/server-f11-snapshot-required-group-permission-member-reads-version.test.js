import {
  app,
  assert,
  assignment,
  call,
  groupFixture,
  request,
  submissionAction,
  submissionRows,
  submit,
  test,
} from './_support/unified-workflows.js'

test('F11 snapshot required, group permission, member reads, version conflict, privacy, frozen members', async () => {
  const f = await groupFixture(),
    { a, c, alice, bob, cara, g } = f
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/students',
    { username: 'cara', name: 'cara同学' },
    201,
  )
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    { title: '名单不全', assignment_summary: '名单不全', work_mode: 'group' },
    409,
  )
  const denied = await submit('bob', a, 'group-denied-key')
  assert.equal(denied.status, 403)
  const first = await submit('alice', a, 'group-success-key')
  assert.equal(first.status, 201, first.text)
  const studentAssignments = await call(
    'teacher',
    'get',
    '/courses/' + c.id + '/students/' + bob + '/submissions',
  )
  assert.equal(studentAssignments.length, 1)
  assert.equal(studentAssignments[0].assignment_id, a.id)
  assert.equal(studentAssignments[0].members.length, 2)
  const member = await call('bob', 'get', '/assignments/' + a.id + '/my-submission')
  assert.equal(member.id, first.body.id)
  assert.equal(member.can_submit, false)
  assert.equal((await call('bob', 'get', member.api_base + '/receipts')).length, 1)
  await call('cara', 'get', member.api_base + '/file', undefined, 403)
  const history = await call('bob', 'get', member.api_base + '/history')
  assert.equal(history.length, 1)
  assert.equal(history[0].receipt_no, first.body.receipt_no)
  assert.ok(history[0].submitted_by_name)
  const download = { kind: 'submission-file', id: member.id, group: true, historyId: history[0].id }
  const ticket = await call('bob', 'post', '/downloads/ticket', download)
  const answer = await request(app).get(ticket.url).expect(200)
  assert.match(answer.text, /答案/)
  await call('cara', 'post', '/downloads/ticket', download, 403)
  await call('bob', 'post', '/downloads/ticket', { ...download, kind: 'submission-package' }, 403)
  await call('teacher', 'put', '/assignments/' + a.id, {
    group_submit_policy: 'any',
  })
  const responses = await Promise.all([
    submit('alice', a, 'group-race-alice', '甲', 1),
    submit('bob', a, 'group-race-bob', '乙', 1),
  ])
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409])
  const e = await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/extensions',
    { reason: '保密延期原因', requested_deadline: '2099-02-01 00:00:00' },
    201,
  )
  const other = await call('bob', 'get', '/assignments/' + a.id + '/extensions')
  assert.equal(other[0].reason, undefined)
  await call('teacher', 'post', '/extensions/' + e.id + '/decision', {
    status: 'approved',
  })
  assert.equal(
    (await call('bob', 'get', '/assignments/' + a.id + '/submission-context')).effective_deadline,
    '2099-02-01 00:00:00',
  )
  await call('teacher', 'put', '/groups/' + g.id, {
    name: '新模板名',
    reason: '调整当前课程组',
    member_ids: [alice, cara],
    leader_id: alice,
  })
  assert.equal(
    (await call('teacher', 'get', '/assignments/' + a.id + '/groups'))[0].members.some(
      (m) => m.id === bob,
    ),
    true,
  )
  await submissionAction('teacher', 'grade', a.id, member.api_base, {
    score: 88,
    comment: '共享教师评语',
  })
  await call('teacher', 'delete', '/courses/' + c.id + '/students/' + bob)
  await call('bob', 'get', member.api_base + '/receipts', undefined, 403)
  const rows = await submissionRows('teacher', a.id)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].members.length, 2)
  assert.ok(rows[0].members.some(({ username }) => username === 'bob'))
  assert.equal(rows[0].score, 88)
  assert.equal(rows[0].submit_count, 2)
})
