import {
  app,
  assert,
  db,
  fs,
  getBinary,
  login,
  makeCourse,
  path,
  processCleanupBatch,
  request,
  requestAs,
  resolveUploadPath,
  test,
} from './notices-materials-test-fixtures.js'

test('[core-04] materials: teacher uploads, student lists and downloads, delete removes file', async () => {
  const teacherToken = await login('teacher')
  const courseId = await makeCourse(teacherToken)
  await requestAs(teacherToken, 'post', `/api/courses/${courseId}/students`).send({
    username: '20260001',
    name: '演示学生',
  })
  const studentToken = await login('20260001')

  const noTitle = await requestAs(teacherToken, 'post', `/api/courses/${courseId}/materials`)
    .field('title', '')
    .attach('file', Buffer.from('内容'), {
      filename: 'x.pdf',
      contentType: 'application/pdf',
    })
  assert.equal(noTitle.status, 400, '标题必填')

  const upload = await requestAs(teacherToken, 'post', `/api/courses/${courseId}/materials`)
    .field('title', '课程讲义')
    .field('description', '第一章')
    .attach('file', Buffer.from('讲义内容'), {
      filename: '讲义.pdf',
      contentType: 'application/pdf',
    })
  assert.equal(upload.status, 201)
  const materialId = upload.body.id
  assert.equal(upload.body.file_name, '讲义.pdf')
  const stored = db.prepare('SELECT file_url FROM materials WHERE id=?').get(materialId)
  const physicalFile = resolveUploadPath(stored.file_url)
  assert.ok(physicalFile && path.isAbsolute(physicalFile))
  assert.equal(fs.readFileSync(physicalFile, 'utf8'), '讲义内容')

  const studentList = await requestAs(studentToken, 'get', `/api/courses/${courseId}/materials`)
  assert.equal(studentList.status, 200)
  assert.equal(studentList.body.length, 1)
  assert.equal(studentList.body[0].file_name, '讲义.pdf')
  assert.equal(studentList.body[0].file_url, undefined, '列表不泄露内部路径')

  const download = await getBinary(`/api/materials/${materialId}/file`, studentToken)
  assert.equal(download.status, 200)
  assert.equal(download.body.toString(), '讲义内容')

  const ticket = await requestAs(studentToken, 'post', '/api/downloads/ticket').send({
    kind: 'material',
    id: materialId,
  })
  assert.equal(ticket.status, 200)
  const resumedDownload = await request(app).get(ticket.body.url).set('Range', 'bytes=0-2')
  assert.equal(resumedDownload.status, 206)
  assert.match(resumedDownload.headers['content-range'], /^bytes 0-2\//)
  const browserDownload = await request(app)
    .get(ticket.body.url)
    .buffer(true)
    .parse((res, cb) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => cb(null, Buffer.concat(chunks)))
    })
  assert.equal(browserDownload.status, 200)
  assert.equal(browserDownload.body.toString(), '讲义内容')

  const invalidTicket = await request(app).get('/api/download-files/not-a-ticket')
  assert.equal(invalidTicket.status, 401)

  const ownCourseId = await makeCourse(teacherToken, '独立准备非成员账号')
  await requestAs(teacherToken, 'post', `/api/courses/${ownCourseId}/students`)
    .send({ username: 'material-outsider', name: '资料非成员' })
    .expect(201)
  const outsiderToken = await login('material-outsider')
  const teacherDownload = await getBinary(`/api/materials/${materialId}/file`, teacherToken)
  assert.equal(teacherDownload.status, 200)
  assert.equal(teacherDownload.body.toString(), '讲义内容')
  await requestAs(teacherToken, 'get', `/api/courses/${courseId}/materials`).expect(200)
  await requestAs(outsiderToken, 'get', `/api/courses/${courseId}/materials`).expect(403)
  await requestAs(outsiderToken, 'get', `/api/materials/${materialId}/file`).expect(403)
  await requestAs(outsiderToken, 'post', '/api/downloads/ticket')
    .send({ kind: 'material', id: materialId })
    .expect(403)

  const del = await requestAs(teacherToken, 'delete', `/api/materials/${materialId}`)
  assert.equal(del.status, 200)
  processCleanupBatch()
  assert.equal(db.prepare('SELECT id FROM materials WHERE id=?').get(materialId), undefined)
  assert.equal(fs.existsSync(physicalFile), false, '删除资料后物理文件必须清理')

  const gone = await getBinary(`/api/materials/${materialId}/file`, studentToken)
  assert.equal(gone.status, 404, '删除后文件不可再下载')
})
