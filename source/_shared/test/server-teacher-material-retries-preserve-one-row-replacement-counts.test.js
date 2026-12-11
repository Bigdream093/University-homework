import {
  app,
  assert,
  call,
  db,
  fixture,
  groupFixture,
  login,
  request,
  submit,
  test,
} from './_support/unified-workflows.js'

test('teacher material retries preserve one row and replacement counts; group deletion cascades histories and receipts', async () => {
  const { c } = await fixture(),
    token = await login('teacher')
  const create = () =>
    request(app)
      .post('/api/courses/' + c.id + '/materials')
      .set('Authorization', 'Bearer ' + token)
      .set('Idempotency-Key', 'teacher-material-once')
      .field('title', '可重试资料')
      .attach('file', Buffer.from('old'), { filename: 'notes.txt' })
  const created = await create(),
    retry = await create()
  assert.equal(created.status, 201)
  assert.equal(retry.status, 200)
  assert.equal(created.body.id, retry.body.id)
  assert.equal(db.prepare('SELECT count(*) n FROM materials WHERE course_id=?').get(c.id).n, 1)
  await request(app)
    .get('/api/materials/' + created.body.id + '/file')
    .set('Authorization', 'Bearer ' + (await login('alice')))
    .expect(200)
  const replace = () =>
    request(app)
      .put('/api/materials/' + created.body.id)
      .set('Authorization', 'Bearer ' + token)
      .set('Idempotency-Key', 'teacher-replace-once')
      .field('title', '可重试资料')
      .attach('file', Buffer.from('new'), { filename: 'notes.txt' })
  const changed = await replace()
  assert.equal(changed.status, 200)
  assert.equal((await replace()).status, 200)
  assert.equal(changed.body.download_count, 1)
  const gf = await groupFixture(),
    submitted = await submit('alice', gf.a, 'delete-group-once', '组答案')
  assert.equal(submitted.status, 201)
  const gid = db.prepare('SELECT id FROM assignment_groups WHERE assignment_id=?').get(gf.a.id).id
  await call('teacher', 'delete', '/assignments/' + gf.a.id)
  assert.equal(
    db.prepare('SELECT count(*) n FROM group_submissions WHERE assignment_group_id=?').get(gid).n,
    0,
  )
  assert.equal(
    db.prepare('SELECT count(*) n FROM submission_receipts WHERE assignment_id=?').get(gf.a.id).n,
    0,
  )
  assert.deepEqual(db.pragma('foreign_key_check'), [])
})
