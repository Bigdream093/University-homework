import {
  app,
  assert,
  assignment,
  call,
  db,
  fixture,
  login,
  request,
  submissionAction,
  submissionRows,
  test,
} from './_support/unified-workflows.js'

test('semester courses archive intact, restore and copy with independent rosters and records', async () => {
  const { c, alice } = await fixture(),
    a = await assignment(c),
    e = await call(
      'alice',
      'post',
      '/assignments/' + a.id + '/extensions',
      { reason: '待处理', requested_deadline: '2099-02-01 00:00:00' },
      201,
    )
  const n = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/notices',
    { title: '草稿通知', status: 'draft' },
    201,
  )
  const updated = await call('teacher', 'put', '/courses/' + c.id, {
    name: c.name,
    semester: ' 2025 秋季 ',
  })
  assert.equal(updated.semester, '2025 秋季')
  db.prepare('UPDATE courses SET invite_code=? WHERE id=?').run('OLD001', c.id)
  assert.equal('invite_code' in (await call('teacher', 'get', '/courses/' + c.id)), false)
  assert.equal(
    'invite_code' in (await call('alice', 'get', '/my/courses')).find((row) => row.id === c.id),
    false,
  )
  const submitted = await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/submit',
    { content: '往期作业' },
    201,
  )
  await submissionAction('teacher', 'grade', a.id, submitted.api_base, { score: 88 })
  await call('teacher', 'post', '/courses/' + c.id + '/archive')
  for (const [method, url, body] of [
    ['post', '/courses/' + c.id + '/students', { username: 'new', name: '新' }],
    [
      'post',
      '/courses/' + c.id + '/assignments',
      { assignment_summary: '作业任务说明', title: '新' },
    ],
    ['put', '/assignments/' + a.id, { title: '新' }],
    ['post', '/courses/' + c.id + '/groups', { name: '组', member_ids: [alice], leader_id: alice }],
    ['delete', '/courses/' + c.id],
  ])
    await call('teacher', method, url, body, 409)
  const archived = await call('teacher', 'get', '/courses/' + c.id)
  assert.equal(archived.status, 'archived')
  assert.equal(archived.semester, '2025 秋季')
  await call('alice', 'post', '/assignments/' + a.id + '/submit', { content: '不能继续提交' }, 409)
  assert.ok(
    (await call('teacher', 'get', '/courses/' + c.id + '/students')).some(
      (row) => row.id === alice,
    ),
  )
  assert.equal(
    (await submissionRows('teacher', a.id)).find((row) => row.id === submitted.id)?.score,
    88,
  )
  assert.equal(
    (await call('alice', 'get', '/assignments/' + a.id + '/extensions'))[0].status,
    'cancelled',
  )
  const draft = await call('teacher', 'get', '/notices/' + n.id)
  assert.equal(draft.status, 'draft')
  assert.equal(draft.title, n.title)
  await call('teacher', 'get', '/courses/' + c.id + '/invite-code', undefined, 404)
  await call('teacher', 'post', '/courses/' + c.id + '/invite-code', undefined, 404)
  await call('alice', 'post', '/courses/join', { invite_code: 'OLD001' }, 404)
  await call('teacher', 'post', '/courses/' + c.id + '/restore')
  assert.equal((await call('teacher', 'get', '/courses/' + c.id)).status, 'active')
  await call('teacher', 'post', '/courses/' + c.id + '/archive')
  const copy = await request(app)
    .post('/api/courses/' + c.id + '/copy')
    .set('Authorization', 'Bearer ' + (await login('teacher')))
    .set('Idempotency-Key', 'copy-once-key')
    .send({ name: '副本', semester: '2026 秋季' })
  assert.equal(copy.status, 201, copy.text)
  const again = await request(app)
    .post('/api/courses/' + c.id + '/copy')
    .set('Authorization', 'Bearer ' + (await login('teacher')))
    .set('Idempotency-Key', 'copy-once-key')
    .send({ name: '副本', semester: '2026 秋季' })
  assert.equal(again.status, 200)
  assert.equal(again.body.id, copy.body.id)
  assert.equal((await call('teacher', 'get', '/courses/' + copy.body.id)).semester, '2026 秋季')
  assert.equal(
    (await submissionRows('teacher', a.id)).find((row) => row.id === submitted.id)?.score,
    88,
  )
  assert.equal(
    db
      .prepare(
        'SELECT count(*) AS count FROM submissions WHERE assignment_id IN (SELECT id FROM assignments WHERE course_id=?)',
      )
      .get(copy.body.id).count,
    0,
  )
  const as = await call('teacher', 'get', '/courses/' + copy.body.id + '/assignments')
  assert.equal(as[0].status, 'draft')
  assert.equal(as[0].deadline, null)
  assert.equal(as[0].assignment_summary, a.assignment_summary)
  assert.equal((await call('teacher', 'get', '/courses/' + copy.body.id + '/students')).length, 0)
})
