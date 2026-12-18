import ExcelJS from 'exceljs'
import {
  app,
  assert,
  call,
  chunk,
  create,
  db,
  fixture,
  fs,
  physicalFile,
  resolveUploadPath,
  processCleanupBatch,
  request,
  test,
} from '../../_shared/test/_support/upload-sessions.js'

test('分片校验失败回滚到已确认位置，重放不追加，后续可继续', async () => {
  const f = await fixture()
  const session = await create(f, 'submission', 8)
  const write = (text, hash) => chunk(f.student, session, text, 'bytes 4-7/8', hash)
  await chunk(f.student, session, 'abcd', 'bytes 0-3/8').expect(200)
  await write('xxxx', '0'.repeat(64)).expect(400)
  assert.equal(fs.readFileSync(physicalFile(session), 'utf8'), 'abcd')
  await write('efgh').expect(200)
  assert.equal((await write('efgh').expect(200)).body.replayed, true)
  assert.equal(fs.readFileSync(physicalFile(session), 'utf8'), 'abcdefgh')
})

test('请求体类型门禁保留 Excel 导入和原始字节分片入口', async () => {
  const f = await fixture()
  const teacher = 'Bearer ' + f.teacher.token
  const student = 'Bearer ' + f.student.token
  await request(app)
    .post('/api/courses')
    .set('Authorization', teacher)
    .field('name', '课程')
    .expect(415)
  await request(app)
    .post('/api/courses')
    .set('Authorization', teacher)
    .type('text')
    .send('课程')
    .expect(415)
  await request(app)
    .post(`/api/assignments/${f.assignment.id}/submit`)
    .set('Authorization', student)
    .type('application/octet-stream')
    .send(Buffer.from('once'))
    .expect(415)

  const workbook = new ExcelJS.Workbook()
  workbook.addWorksheet('名单').addRows([
    ['学号', '姓名'],
    ['media-gate-student', '学生'],
  ])
  const imported = await request(app)
    .post(`/api/courses/${f.course.id}/students/import`)
    .set('Authorization', teacher)
    .attach('file', Buffer.from(await workbook.xlsx.writeBuffer()), 'roster.xlsx')
    .expect(200)
  assert.equal(imported.body.joined, 1)

  const session = await create(f, 'submission', 4)
  const uploaded = await chunk(f.student, session, 'once', 'bytes 0-3/4')
  assert.equal(uploaded.status, 200)
  assert.equal(uploaded.body.uploaded_bytes, 4)
})

for (const kind of ['submission', 'material']) {
  test(`损坏的 ${kind} 上传会话保留分片，补齐信息后可幂等完成`, async () => {
    const f = await fixture()
    const actor = kind === 'submission' ? f.student : f.teacher
    const session = await create(f, kind, 4)
    const url = '/upload-sessions/' + session.id
    assert.equal((await chunk(actor, session, 'once', 'bytes 0-3/4')).status, 200)
    db.prepare('UPDATE upload_sessions SET metadata_json=? WHERE id=?').run('{坏', session.id)

    const recovered = await call(actor, 'get', url)
    assert.deepEqual(recovered.metadata, {})
    assert.equal(recovered.metadata_json, null)
    const rejected = await call(actor, 'post', url + '/complete', {}, 409)
    assert.equal(rejected.code, 'UPLOAD_METADATA_REQUIRED')
    const retained = await call(actor, 'get', url)
    assert.equal(retained.state, 'uploading')
    assert.equal(retained.files[0].uploaded_bytes, 4)
    assert.equal(fs.readFileSync(physicalFile(session), 'utf8'), 'once')

    const [field, value] = kind === 'submission' ? ['content', '恢复作业'] : ['title', '恢复资料']
    const result = await call(actor, 'post', url + '/complete', { metadata: { [field]: value } })
    const completed = await call(actor, 'get', url)
    assert.equal(completed.state, 'succeeded')
    assert.deepEqual(JSON.parse(completed.result_json), result)
    assert.equal(completed.metadata[field], value)
    assert.deepEqual(await call(actor, 'post', url + '/complete', {}), result)
  })
}

test('[core-07] 分片完成重试及会话清理：权威结果始终只有同一回执', async () => {
  const f = await fixture()
  const session = await create(f, 'submission', 4)
  const path = '/upload-sessions/' + session.id
  const outcome = '/assignments/' + f.assignment.id + '/submission-outcome/' + session.id
  assert.deepEqual(await call(f.student, 'get', outcome), { state: 'uploading' })
  const uploaded = await chunk(f.student, session, 'once', 'bytes 0-3/4').expect(200)
  assert.equal(uploaded.body.uploaded_bytes, 4)
  const result = await call(f.student, 'post', path + '/complete', {})
  const remote = await call(f.student, 'get', path)
  assert.equal(remote.state, 'succeeded')
  assert.deepEqual(JSON.parse(remote.result_json), result)
  assert.deepEqual(await call(f.student, 'post', path + '/complete', {}), result)
  assert.equal(result.submit_count, 1)
  assert.equal(
    db.prepare('SELECT submit_count FROM submissions WHERE assignment_id=?').get(f.assignment.id)
      .submit_count,
    1,
  )
  db.prepare("UPDATE upload_sessions SET expires_at='2000-01-01 00:00:00' WHERE id=?").run(
    session.id,
  )
  await call(f.student, 'get', path, undefined, 410)
  const saved = await call(f.student, 'get', outcome)
  assert.equal(saved.state, 'succeeded')
  assert.equal(saved.result.receipt_no, result.receipt_no)
  db.prepare('DELETE FROM upload_sessions WHERE id=?').run(session.id)
  assert.deepEqual(await call(f.student, 'get', outcome), saved)
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    f.course.id,
    f.other.id,
  )
  assert.deepEqual(await call(f.other, 'get', outcome), { state: 'unknown' })
  const receipts = await call(f.student, 'get', result.api_base + '/receipts')
  assert.deepEqual(
    receipts.map(({ receipt_no }) => receipt_no),
    [result.receipt_no],
  )
})

test('分片协议：会话越权、错误摘要、缺片完成与取消物理清理', async () => {
  const f = await fixture(),
    session = await create(f, 'submission', 6)
  for (const method of ['get', 'delete'])
    await call(f.other, method, '/upload-sessions/' + session.id, undefined, 404)
  assert.equal((await chunk(f.other, session, 'abc', 'bytes 0-2/6')).status, 404)
  assert.equal((await chunk(f.student, session, 'abc', 'bytes 0-2/6', '0'.repeat(64))).status, 400)
  assert.equal(
    (await call(f.student, 'get', '/upload-sessions/' + session.id)).files[0].uploaded_bytes,
    0,
  )
  assert.equal((await chunk(f.student, session, 'abc', 'bytes 0-2/6')).status, 200)
  await call(f.student, 'post', `/upload-sessions/${session.id}/complete`, {}, 409)
  assert.equal(
    db.prepare('SELECT count(*) n FROM submissions WHERE assignment_id=?').get(f.assignment.id).n,
    0,
  )
  const physical = physicalFile(session)
  assert.equal(fs.readFileSync(physical, 'utf8'), 'abc')
  await call(f.student, 'delete', '/upload-sessions/' + session.id)
  processCleanupBatch()
  assert.equal(fs.existsSync(physical), false)
  assert.equal(
    db.prepare('SELECT count(*) n FROM upload_session_files WHERE session_id=?').get(session.id).n,
    0,
  )
  assert.equal(
    db
      .prepare('SELECT count(*) n FROM submission_receipts WHERE assignment_id=?')
      .get(f.assignment.id).n,
    0,
  )
})

test('追加重交途中切换覆盖模式，旧会话不能替换原文件', async () => {
  const f = await fixture()
  const url = '/assignments/' + f.assignment.id
  await call(f.teacher, 'put', url, { allow_resubmit_count: 1, submission_mode: 'append' })
  const first = await create(f, 'submission', 4)
  await chunk(f.student, first, 'once', 'bytes 0-3/4').expect(200)
  await call(f.student, 'post', '/upload-sessions/' + first.id + '/complete', {})
  const session = await call(
    f.student,
    'post',
    '/upload-sessions',
    {
      kind: 'submission',
      assignment_id: f.assignment.id,
      base_version: 1,
      metadata: { submission_mode: 'append' },
      files: [{ client_id: 'source', role: 'source', name: 'second.zip', size: 4 }],
    },
    201,
  )
  await chunk(f.student, session, 'next', 'bytes 0-3/4').expect(200)
  await call(f.teacher, 'put', url, { submission_mode: 'overwrite' })
  const failed = await call(
    f.student,
    'post',
    '/upload-sessions/' + session.id + '/complete',
    {},
    409,
  )
  assert.match(failed.message, /重交方式/)
  const saved = await call(f.student, 'get', url + '/my-submission')
  assert.equal(saved.submit_count, 1)
  const row = db.prepare('SELECT file_url FROM submissions WHERE id=?').get(saved.id)
  assert.equal(fs.readFileSync(resolveUploadPath(row.file_url), 'utf8'), 'once')
  const bad = await request(app)
    .post('/api' + url + '/submit')
    .set('Authorization', 'Bearer ' + f.student.token)
    .field('base_version', '1')
    .field('submission_mode', 'append')
    .attach('file', Buffer.from('next'), 'next.zip')
    .expect(409)
  assert.equal(bad.body.code, 'SUBMISSION_VERSION_CONFLICT')
  assert.equal(fs.readFileSync(resolveUploadPath(row.file_url), 'utf8'), 'once')
})
