import { app, assert, db, loginForTest, request, test } from './material-limit-test-fixtures.js'

test('course material size limit uses its independent configuration and maps Multer error to 413', async () => {
  const login = await loginForTest(request, app, 'teacher')
  const token = login.body.token,
    course = await request(app)
      .post('/api/courses')
      .set('Authorization', 'Bearer ' + token)
      .send({ name: '资料上限测试' })
  assert.equal(course.status, 201)
  const limit = 1024 * 1024
  const policy = await request(app).get('/api/client-policy').expect(200)
  assert.equal(policy.body.materialUploadMaxBytes, limit)
  for (const [size, status] of [
    [limit, 201],
    [limit + 1, 400],
  ]) {
    await request(app)
      .post('/api/upload-sessions')
      .set('Authorization', 'Bearer ' + token)
      .send({
        kind: 'material',
        mode: 'create',
        course_id: course.body.id,
        metadata: { title: '资料' },
        files: [{ client_id: 'file-0', role: 'file', order: 0, name: 'large.pdf', size }],
      })
      .expect(status)
  }
  const response = await request(app)
    .post('/api/courses/' + course.body.id + '/materials')
    .set('Authorization', 'Bearer ' + token)
    .field('title', '超限资料')
    .attach('file', Buffer.alloc(1024 * 1024 + 1), { filename: 'large.pdf' })
  assert.equal(response.status, 413)
  assert.match(response.body.message, /课程资料限制单文件不超过 1M/)
  assert.equal(
    db.prepare('SELECT count(*) count FROM materials WHERE course_id=?').get(course.body.id).count,
    0,
  )
})
