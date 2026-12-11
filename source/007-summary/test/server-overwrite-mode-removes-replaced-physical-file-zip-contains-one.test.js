import {
  app,
  assert,
  db,
  diskPath,
  fs,
  getBinary,
  processCleanupBatch,
  request,
  submissionFixture,
  test,
  zipEntryNames,
} from '../../_shared/test/_support/submission-packages.js'

test('overwrite mode removes the replaced physical file and zip contains one entry', async () => {
  const { teacherToken, studentToken, assignmentId } = await submissionFixture(
    'overwrite',
    'document',
  )

  const first = await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .attach('file', Buffer.from('old'), {
      filename: '旧版.zip',
      contentType: 'application/zip',
    })
  assert.equal(first.status, 201)
  const firstFile = db
    .prepare('SELECT file_url FROM submissions WHERE id=?')
    .get(first.body.id).file_url

  const originalHistory = db
    .prepare('SELECT id FROM submission_history WHERE submission_id=?')
    .get(first.body.id)
  const originalFile = {
    kind: 'submission-file',
    id: first.body.id,
    historyId: originalHistory.id,
  }
  const ticket = await request(app)
    .post('/api/downloads/ticket')
    .set('Authorization', 'Bearer ' + studentToken)
    .send(originalFile)
    .expect(200)
  const downloaded = await getBinary(ticket.body.url)
  assert.equal(downloaded.status, 200)
  assert.equal(downloaded.body.toString(), 'old')

  const second = await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .field('base_version', '1')
    .attach('file', Buffer.from('new'), {
      filename: '新版.zip',
      contentType: 'application/zip',
    })
  assert.equal(second.status, 201)
  assert.equal(second.body.id, first.body.id)
  assert.equal(second.body.submit_count, 2)
  await request(app).get(ticket.body.url).expect(404)
  await request(app)
    .post('/api/downloads/ticket')
    .set('Authorization', 'Bearer ' + studentToken)
    .send(originalFile)
    .expect(404)
  const secondFile = db
    .prepare('SELECT file_url FROM submissions WHERE id=?')
    .get(second.body.id).file_url
  assert.notEqual(secondFile, firstFile)
  processCleanupBatch()
  assert.equal(fs.existsSync(diskPath(firstFile)), false, '覆盖模式下旧文件应被删除')
  assert.equal(fs.existsSync(diskPath(secondFile)), true, '新文件应继续存在')
  const history = db
    .prepare('SELECT file_url,file_state FROM submission_history WHERE submission_id=? ORDER BY id')
    .all(second.body.id)
  assert.deepEqual(history, [
    { file_url: firstFile, file_state: 'replaced' },
    { file_url: secondFile, file_state: 'available' },
  ])

  const zipRes = await getBinary(`/api/assignments/${assignmentId}/package`, teacherToken)
  assert.equal(zipRes.status, 200)
  const names = zipEntryNames(zipRes.body)
  assert.equal(names.length, 1, '覆盖模式下压缩包只应包含最新文件')
})
