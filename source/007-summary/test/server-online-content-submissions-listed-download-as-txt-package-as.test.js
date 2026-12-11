import {
  app,
  assert,
  getBinary,
  request,
  submissionFixture,
  test,
  zipEntryNames,
} from '../../_shared/test/_support/submission-packages.js'

test('online-content submissions are listed, download as txt and package as a txt entry', async () => {
  const { teacherToken, studentToken, assignmentId } = await submissionFixture('append', 'online')

  const online = await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ content: '这是我的在线作答第一版' })
  assert.equal(online.status, 201)
  const submissionId = online.body.id

  const list = await request(app)
    .get(`/api/assignments/${assignmentId}/submissions`)
    .set('Authorization', `Bearer ${teacherToken}`)
  assert.equal(list.status, 200)
  const row = list.body.rows.find((r) => r.username === '20260001')
  assert.ok(row, '学生行存在')
  assert.equal(row.files.length, 1, '在线作答也应出现在文件列表中')
  assert.equal(row.files[0].file_name, null, '在线作答无 file_name')
  assert.equal(row.files[0].content, '这是我的在线作答第一版')
  assert.ok(row.files[0].history_id)

  const download = await getBinary(
    `/api/submissions/${submissionId}/file?history_id=${row.files[0].history_id}`,
    teacherToken,
  )
  assert.equal(download.status, 200)
  assert.match(download.headers['content-type'], /text\/plain/, '在线作答以纯文本返回')
  assert.equal(download.body.toString(), '这是我的在线作答第一版')

  const latestDownload = await getBinary(`/api/submissions/${submissionId}/file`, teacherToken)
  assert.equal(latestDownload.status, 200)
  assert.equal(
    latestDownload.body.toString(),
    '这是我的在线作答第一版',
    '不带 history_id 也返回在线内容',
  )

  const zip = await getBinary(`/api/assignments/${assignmentId}/package`, teacherToken)
  assert.equal(zip.status, 200)
  const names = zipEntryNames(zip.body)
  assert.equal(names.length, 1, '压缩包应包含一个在线作答条目')
  assert.ok(names[0].endsWith('.txt'), `在线作答应打包为 txt: ${names.join(', ')}`)
})
