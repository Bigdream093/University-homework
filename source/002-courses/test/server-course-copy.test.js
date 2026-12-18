import {
  app,
  assert,
  assignment,
  call,
  db,
  diskPath,
  fixture,
  fs,
  login,
  processCleanupBatch,
  request,
  test,
} from '../../_shared/test/_support/unified-workflows.js'

test('copied final becomes a deletable draft without changing the original', async () => {
  const { c } = await fixture()
  const a = await assignment(c)
  await call('teacher', 'put', '/courses/' + c.id + '/grade-config', {
    daily_ratio: 0,
    final_ratio: 100,
    final_assignment_id: a.id,
    weights: [],
  })
  const copy = await request(app)
    .post('/api/courses/' + c.id + '/copy')
    .set('Authorization', 'Bearer ' + (await login('teacher')))
    .set('Idempotency-Key', 'copy-final-draft-key')
    .send({ name: 'New semester' })
  assert.equal(copy.status, 201, copy.text)
  const [draft] = await call('teacher', 'get', '/courses/' + copy.body.id + '/assignments')
  assert.equal(draft.status, 'draft')
  assert.equal(draft.is_final, 0)
  await call('teacher', 'delete', '/assignments/' + draft.id)
  assert.equal(db.prepare('SELECT is_final FROM assignments WHERE id=?').get(a.id).is_final, 1)
})

test('copying uses independent files; copy failure rolls back course and marks operation failed', async () => {
  const { c } = await fixture(),
    token = await login('teacher')
  for (const title of ['资料一', '资料二']) {
    const r = await request(app)
      .post('/api/courses/' + c.id + '/materials')
      .set('Authorization', 'Bearer ' + token)
      .field('title', title)
      .attach('file', Buffer.from(title), { filename: 'notes.txt' })
    assert.equal(r.status, 201, r.text)
  }
  const copy = await request(app)
    .post('/api/courses/' + c.id + '/copy')
    .set('Authorization', 'Bearer ' + token)
    .set('Idempotency-Key', 'copy-materials-key')
    .send({ name: '独立副本' })
  assert.equal(copy.status, 201, copy.text)
  const original = db.prepare('SELECT * FROM materials WHERE course_id=? ORDER BY id').all(c.id),
    cloned = db.prepare('SELECT * FROM materials WHERE course_id=? ORDER BY id').all(copy.body.id)
  const copiedCourse = db.prepare('SELECT group_enabled FROM courses WHERE id=?').get(copy.body.id)
  assert.equal(copiedCourse.group_enabled, 1)
  assert.equal(cloned.length, 2)
  assert.notEqual(original[0].file_url, cloned[0].file_url)
  assert.equal(fs.readFileSync(diskPath(cloned[0].file_url), 'utf8'), '资料一')
  await call('teacher', 'delete', '/materials/' + original[0].id)
  processCleanupBatch()
  assert.equal(fs.readFileSync(diskPath(cloned[0].file_url), 'utf8'), '资料一')
  const count = db.prepare('SELECT count(*) n FROM courses').get().n
  const realCopy = fs.copyFileSync
  let calls = 0
  fs.copyFileSync = (...args) => {
    calls++
    if (calls === 2) throw new Error('simulated disk failure')
    return realCopy(...args)
  }
  try {
    const failed = await request(app)
      .post('/api/courses/' + copy.body.id + '/copy')
      .set('Authorization', 'Bearer ' + token)
      .set('Idempotency-Key', 'copy-failure-key')
      .send({ name: '不应留下半成品' })
    assert.equal(failed.status, 500)
    assert.equal(db.prepare('SELECT count(*) n FROM courses').get().n, count)
    const operation = await request(app)
      .get('/api/courses/' + copy.body.id + '/copy-status/copy-failure-key')
      .set('Authorization', 'Bearer ' + token)
      .expect(200)
    assert.equal(operation.body.state, 'failed')
  } finally {
    fs.copyFileSync = realCopy
  }
})

test('往期课程关闭分组后仅复制个人作业，不改变原课的历史分组作业', async () => {
  const { c } = await fixture()
  const create = db.prepare(
    "INSERT INTO assignments(course_id,title,work_mode,status) VALUES(?,?,?,'closed')",
  )
  create.run(c.id, '个人练习', 'individual')
  create.run(c.id, '小组练习', 'group')
  await call('teacher', 'put', '/courses/' + c.id, { name: c.name, group_enabled: false })
  await call('teacher', 'post', '/courses/' + c.id + '/archive')
  const copy = await request(app)
    .post('/api/courses/' + c.id + '/copy')
    .set('Authorization', 'Bearer ' + (await login('teacher')))
    .set('Idempotency-Key', 'copy-group-disabled-history')
    .send({ name: '下学期' })
    .expect(201)
  const tasks = db.prepare('SELECT work_mode,status FROM assignments WHERE course_id=? ORDER BY id')
  assert.deepEqual(tasks.all(copy.body.id), [{ work_mode: 'individual', status: 'draft' }])
  assert.equal(tasks.all(c.id).length, 2)
  assert.equal((await call('teacher', 'get', '/courses/' + copy.body.id)).group_enabled, false)
})
