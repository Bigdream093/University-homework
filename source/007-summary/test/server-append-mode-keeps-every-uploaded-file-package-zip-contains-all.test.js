import {
  app,
  assert,
  db,
  diskPath,
  fs,
  getBinary,
  request,
  submissionFixture,
  test,
  zipEntryNames,
} from '../../_shared/test/_support/submission-packages.js'

test('append mode keeps every uploaded file and the package zip contains all versions', async () => {
  const { teacherToken, studentToken, assignmentId } = await submissionFixture('append', 'document')

  const first = await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .attach('file', Buffer.from('first version'), {
      filename: '草稿一.zip',
      contentType: 'application/zip',
    })
  assert.equal(first.status, 201)
  const firstFile = db
    .prepare('SELECT file_url FROM submissions WHERE id=?')
    .get(first.body.id).file_url
  assert.ok(fs.existsSync(diskPath(firstFile)))
  db.prepare(
    "UPDATE submission_history SET file_name=replace(file_name,'.zip','_准时.zip') WHERE submission_id=?",
  ).run(first.body.id)

  const second = await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .field('base_version', '1')
    .attach('file', Buffer.from('second version'), {
      filename: '补充二.zip',
      contentType: 'application/zip',
    })
  assert.equal(second.status, 201)
  const secondFile = db
    .prepare('SELECT file_url FROM submissions WHERE id=?')
    .get(second.body.id).file_url
  assert.ok(fs.existsSync(diskPath(secondFile)))
  assert.ok(fs.existsSync(diskPath(firstFile)), '追加模式下旧文件不应被删除')

  const history = db
    .prepare('SELECT file_url FROM submission_history WHERE submission_id=? ORDER BY id')
    .all(first.body.id)
  assert.equal(history.filter((row) => row.file_url).length, 2, '历史中应保留两次文件记录')

  const zipRes = await getBinary(`/api/assignments/${assignmentId}/package`, teacherToken)
  assert.equal(zipRes.status, 200)
  assert.match(zipRes.headers['content-type'], /application\/zip/)
  const buffer = zipRes.body
  assert.equal(buffer.readUInt32LE(0), 0x04034b50, 'zip 应以 PK\x03\x04 开头')
  const names = zipEntryNames(buffer)
  assert.equal(names.length, 2, '压缩包应包含两个文件')
  assert.ok(
    names.some((name) => name.endsWith('.zip')),
    `压缩包包含附件: ${names.join(', ')}`,
  )
  assert.ok(
    names.every(
      (name, index) => name === `演示学生_20260001/第0${index + 1}次_附件_演示学生_20260001.zip`,
    ),
    `附件按姓名学号命名: ${names.join(', ')}`,
  )
  assert.doesNotMatch(names.join('\n'), /_(?:准时|迟交)\./)
  assert.doesNotMatch(names.join('\n'), /第\d+次_[^/]*_(?:准时|迟交)\//)

  const denied = await request(app)
    .get(`/api/assignments/${assignmentId}/package`)
    .set('Authorization', `Bearer ${studentToken}`)
  assert.equal(denied.status, 403, '学生不能调用打包下载')

  const requestId = 'download-package-range-0001'
  const partial = await request(app)
    .get(`/api/assignments/${assignmentId}/package`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .set('X-Download-Request-Id', requestId)
    .set('Range', 'bytes=0-15')
  assert.equal(partial.status, 206, '后台下载的压缩包应支持断点')
  assert.match(partial.headers['content-range'], /^bytes 0-15\/\d+$/)
  assert.equal(Number(partial.headers['content-length']), 16)

  const ticket = await request(app)
    .post('/api/downloads/ticket')
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ kind: 'assignment-package', id: assignmentId })
  assert.equal(ticket.status, 200)
  const browserZip = await getBinary(ticket.body.url)
  assert.equal(browserZip.status, 200, '浏览器应直接接收文件流')
  assert.equal(browserZip.body.readUInt32LE(0), 0x04034b50)
})
