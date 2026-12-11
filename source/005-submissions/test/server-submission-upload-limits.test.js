import {
  app,
  assert,
  assignment,
  db,
  fixture,
  fs,
  login,
  path,
  request,
  submissionRows,
  test,
} from '../../_shared/test/_support/unified-workflows.js'

test('文件作业拒绝纯文字，附合规文件时可提交', async () => {
  const { c } = await fixture()
  const work = await assignment(c, { type: 'document' })

  const studentToken = await login('alice')
  const textOnly = await request(app)
    .post(`/api/assignments/${work.id}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ content: '只有文字，未附文件' })
  assert.equal(textOnly.status, 400, textOnly.text)
  const submit = await request(app)
    .post(`/api/assignments/${work.id}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .attach('file', Buffer.from('ok'), {
      filename: '小文件.zip',
      contentType: 'application/zip',
    })
  assert.equal(submit.status, 201)
})

test('student upload over the assignment limit is rejected with no record and no residue', async () => {
  const { c } = await fixture()
  const work = await assignment(c, { type: 'document', max_file_mb: 100 })
  const assignmentId = work.id

  const studentToken = await login('alice')

  const stagedFiles = () => {
    const directory = path.join(process.env.UPLOAD_DIR, '.staging')
    return fs.existsSync(directory)
      ? fs
          .readdirSync(directory, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => path.join(entry.parentPath, entry.name))
          .sort()
      : []
  }
  const stagingBefore = stagedFiles()

  const over = await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .attach('file', Buffer.alloc(100 * 1024 * 1024 + 4096, 1), {
      filename: '超大.zip',
      contentType: 'application/zip',
    })
  assert.equal(over.status, 413)
  assert.match(over.body.message, /100M/)
  assert.equal(
    db.prepare('SELECT count(*) n FROM submissions WHERE assignment_id=?').get(assignmentId).n,
    0,
  )
  assert.equal(
    db
      .prepare(
        'SELECT count(*) n FROM submission_history h JOIN submissions s ON s.id=h.submission_id WHERE s.assignment_id=?',
      )
      .get(assignmentId).n,
    0,
  )
  assert.equal(
    db.prepare('SELECT count(*) n FROM submission_receipts WHERE assignment_id=?').get(assignmentId)
      .n,
    0,
  )
  assert.deepEqual(db.pragma('foreign_key_check'), [])
  assert.deepEqual(stagedFiles(), stagingBefore, '超限请求结束后暂存文件必须恢复原状')

  const under = await request(app)
    .post(`/api/assignments/${assignmentId}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .attach('file', Buffer.from('small file'), {
      filename: '正常.pdf',
      contentType: 'application/pdf',
    })
  assert.equal(under.status, 201, '限制内文件正常提交')

  const rows = await submissionRows('teacher', assignmentId)
  const row = rows.find((item) => item.username === 'alice')
  assert.equal(row.submit_count, 1, '超限上传不计入提交次数')
  assert.equal(
    row.file_name.endsWith('.pdf') && !/_(?:准时|迟交)\.pdf$/.test(row.file_name),
    true,
    '提交文件使用规范名，迟交状态单独记录',
  )
})
