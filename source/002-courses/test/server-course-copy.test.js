import {
  app,
  assert,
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
