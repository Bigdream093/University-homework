import {
  app,
  assert,
  call,
  db,
  fixture,
  login,
  request,
  test,
} from './_support/unified-workflows.js'

test('F01 complete downloads count atomically; HEAD, Range and teacher reads do not', async () => {
  const { c } = await fixture(),
    token = await login('teacher'),
    student = await login('alice')
  const r = await request(app)
    .post('/api/courses/' + c.id + '/materials')
    .set('Authorization', 'Bearer ' + token)
    .set('Idempotency-Key', 'material-count-key')
    .field('title', '视频')
    .attach('file', Buffer.from('0123456789'), { filename: 'video.mp4' })
  assert.equal(r.status, 201, r.text)
  const url = '/api/materials/' + r.body.id + '/file'
  await request(app)
    .head(url)
    .set('Authorization', 'Bearer ' + student)
    .expect(200)
  await request(app)
    .get(url)
    .set('Authorization', 'Bearer ' + student)
    .set('Range', 'bytes=0-2')
    .expect(206)
  await request(app)
    .get(url)
    .set('Authorization', 'Bearer ' + token)
    .expect(200)
  assert.equal((await call('alice', 'get', '/courses/' + c.id + '/materials'))[0].download_count, 0)
  await Promise.all([
    request(app)
      .get(url)
      .set('Authorization', 'Bearer ' + student)
      .expect(200),
    request(app)
      .get(url)
      .set('Authorization', 'Bearer ' + student)
      .expect(200),
  ])
  assert.equal((await call('alice', 'get', '/courses/' + c.id + '/materials'))[0].download_count, 2)
  const list = await call('teacher', 'get', '/materials/' + r.body.id + '/downloads')
  assert.equal(list.length, 1)
  assert.equal(list[0].username, 'alice')
  assert.equal(list[0].download_count, 2)
  await call('alice', 'get', '/materials/' + r.body.id + '/downloads', undefined, 403)
  const completionUrl = `/materials/${r.body.id}/download-completed`
  const download_id = 'material-009-failed-update'
  db.exec(`CREATE TEMP TRIGGER reject_material_count BEFORE UPDATE ON material_downloads
    BEGIN SELECT RAISE(ABORT, 'injected statistics failure'); END`)
  try {
    await call('alice', 'post', completionUrl, { download_id }, 500)
    assert.equal(
      db.prepare('SELECT 1 FROM material_download_events WHERE request_id=?').get(download_id),
      undefined,
    )
  } finally {
    db.exec('DROP TRIGGER reject_material_count')
  }
  const reports = await Promise.all([
    call('alice', 'post', completionUrl, { download_id }),
    call('alice', 'post', completionUrl, { download_id }),
  ])
  assert.deepEqual(reports.map(({ counted }) => counted).sort(), [false, true])
  assert.equal(
    (await call('teacher', 'get', `/materials/${r.body.id}/downloads`))[0].download_count,
    3,
  )
})
