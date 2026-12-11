import {
  app,
  assert,
  db,
  getBinary,
  request,
  submissionFixture,
  test,
} from '../../_shared/test/_support/submission-packages.js'

test('submissions list exposes every append-mode file; first and latest versions are downloadable', async () => {
  const { teacherToken, studentToken, assignmentId } = await submissionFixture('append', 'document')

  const first = await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .attach('file', Buffer.from('first version'), {
      filename: '草稿一.zip',
      contentType: 'application/zip',
    })
  assert.equal(first.status, 201)
  const submissionId = first.body.id

  await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .field('base_version', '1')
    .attach('file', Buffer.from('second version'), {
      filename: '补充二.zip',
      contentType: 'application/zip',
    })
  await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .field('base_version', '2')
    .attach('file', Buffer.from('third version'), {
      filename: '补充三.zip',
      contentType: 'application/zip',
    })

  const list = await request(app)
    .get(`/api/assignments/${assignmentId}/submissions`)
    .set('Authorization', `Bearer ${teacherToken}`)
  assert.equal(list.status, 200)
  const row = list.body.rows.find((r) => r.username === '20260001')
  assert.ok(row, '学生行存在')
  assert.equal(row.files.length, 3, '追加模式下文件列表应有 3 个')
  assert.ok(
    row.files.every((f) => f.history_id),
    '每个文件都有 history_id',
  )
  assert.ok(
    row.files.every(
      (f) => f.file_name.endsWith('.zip') && !/_(?:准时|迟交)\.zip$/.test(f.file_name),
    ),
    '文件名为规范命名',
  )

  const firstHistoryId = row.files[0].history_id
  db.prepare('UPDATE submission_history SET file_name=? WHERE id=?').run(
    row.files[0].file_name.replace(/\.zip$/, '_迟交.zip'),
    firstHistoryId,
  )
  const firstDownload = await getBinary(
    `/api/submissions/${submissionId}/file?history_id=${firstHistoryId}`,
    teacherToken,
  )
  assert.equal(firstDownload.status, 200)
  const encodedName =
    firstDownload.headers['content-disposition']?.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  assert.ok(encodedName, '下载响应提供规范文件名')
  assert.doesNotMatch(decodeURIComponent(encodedName), /_(?:准时|迟交)\.zip$/)
  assert.equal(firstDownload.body.toString(), 'first version', '按 history_id 下载到第一个文件')

  const latestDownload = await getBinary(`/api/submissions/${submissionId}/file`, teacherToken)
  assert.equal(latestDownload.status, 200)
  assert.equal(latestDownload.body.toString(), 'third version', '不带 history_id 下载到最新文件')

  const invalidDownload = await getBinary(
    `/api/submissions/${submissionId}/file?history_id=999999`,
    teacherToken,
  )
  assert.equal(invalidDownload.status, 404, '无效 history_id 返回 404')
})
