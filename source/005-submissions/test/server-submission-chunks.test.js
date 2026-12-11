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
  processCleanupBatch,
  request,
  test,
} from '../../_shared/test/_support/upload-sessions.js'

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
  workbook.addWorksheet('名单').addRows([['学号', '姓名'], ['media-gate-student', '学生']])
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

test('分片完成重试：同一回执、一次提交，不重复消耗次数', async () => {
  const f = await fixture(),
    session = await create(f, 'submission', 4)
  assert.equal((await chunk(f.student, session, 'once', 'bytes 0-3/4')).status, 200)
  const result = await call(f.student, 'post', `/upload-sessions/${session.id}/complete`, {})
  const remote = await call(f.student, 'get', '/upload-sessions/' + session.id)
  assert.equal(remote.state, 'succeeded')
  assert.deepEqual(JSON.parse(remote.result_json), result)
  assert.deepEqual(
    await call(f.student, 'post', `/upload-sessions/${session.id}/complete`, {}),
    result,
  )
  assert.equal(result.submit_count, 1)
  assert.equal(
    db.prepare('SELECT submit_count FROM submissions WHERE assignment_id=?').get(f.assignment.id)
      .submit_count,
    1,
  )
  assert.equal((await call(f.student, 'get', result.api_base + '/receipts')).length, 1)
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
