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
  resolveUploadPath,
  saveMaterialSession,
  test,
} from '../../_shared/test/_support/upload-sessions.js'
import { createHash } from 'node:crypto'
import { PassThrough } from 'node:stream'
import { writeUploadChunk } from '../../_shared/server/shared/files/upload/uploadSessions.js'

test('资料分片完成：关联正确课程及文件，重复完成只创建一条记录', async () => {
  const f = await fixture(),
    session = await create(f, 'material', 6)
  // Byte assembly across real chunks; the 8 MB boundary remains in the browser test.
  assert.equal((await chunk(f.teacher, session, 'abc', 'bytes 0-2/6')).status, 200)
  assert.equal((await chunk(f.teacher, session, 'XYZ', 'bytes 3-5/6')).status, 200)
  const result = await call(f.teacher, 'post', `/upload-sessions/${session.id}/complete`, {
    metadata: { title: '分片资料' },
  })
  assert.deepEqual(
    await call(f.teacher, 'post', `/upload-sessions/${session.id}/complete`, {
      metadata: { title: '分片资料' },
    }),
    result,
  )
  const materials = await call(f.teacher, 'get', `/courses/${f.course.id}/materials`)
  assert.equal(materials.length, 1)
  assert.equal(materials[0].title, '分片资料')
  const download = await request(app)
    .get(`/api/materials/${materials[0].id}/file`)
    .set('Authorization', 'Bearer ' + f.teacher.token)
    .buffer(true)
    .parse((response, done) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () => done(null, Buffer.concat(chunks)))
      response.on('error', done)
    })
  assert.equal(download.status, 200)
  assert.deepEqual(download.body, Buffer.from('abcXYZ'))
  await call(f.teacher, 'post', `/courses/${f.course.id}/archive`)
  assert.deepEqual(await call(f.teacher, 'post', `/upload-sessions/${session.id}/complete`), result)
})

test('课程归档与收片并发：停止提交，正在写入的文件等请求退出后才清理', async () => {
  const f = await fixture()
  const session = await create(f, 'material', 3)
  const physical = physicalFile(session)
  const stream = new PassThrough()
  const writing = assert.rejects(
    writeUploadChunk({
      sessionId: session.id,
      fileId: session.files[0].id,
      user: { id: f.teacher.id },
      range: 'bytes 0-2/3',
      chunkHash: createHash('sha256').update('abc').digest('hex'),
      stream,
    }),
    { status: 409 },
  )
  try {
    await call(f.teacher, 'post', `/courses/${f.course.id}/archive`)
    processCleanupBatch()
    assert.equal(fs.existsSync(physical), true)
  } finally {
    stream.end('abc')
    await writing
  }
  const view = await call(f.teacher, 'get', `/upload-sessions/${session.id}`)
  assert.equal(view.state, 'cancelled')
  assert.equal(view.files[0].uploaded_bytes, 0)
  const complete = await request(app)
    .post(`/api/upload-sessions/${session.id}/complete`)
    .set('Authorization', 'Bearer ' + f.teacher.token)
    .expect(409)
  assert.match(complete.body.message, /课程已归档/)
  processCleanupBatch()
  assert.equal(fs.existsSync(physical), false)
})

test('资料会话取消：清理已写入文件，不创建资料记录', async () => {
  const f = await fixture(),
    session = await create(f, 'material', 6)
  assert.equal((await chunk(f.teacher, session, 'abc', 'bytes 0-2/6')).status, 200)
  const physical = physicalFile(session)
  assert.equal(fs.existsSync(physical), true)
  await call(f.teacher, 'delete', '/upload-sessions/' + session.id)
  processCleanupBatch()
  assert.equal(fs.existsSync(physical), false)
  assert.deepEqual(await call(f.teacher, 'get', `/courses/${f.course.id}/materials`), [])
})

for (const mode of ['create', 'update'])
  test(`资料${mode}：完成回调与写入同事务，失败回滚，成功仅调用一次`, async () => {
    const f = await fixture()
    const user = { id: f.teacher.id, role: 'teacher' }
    const originalFile = {
      storageKey: `material/${f.course.id}-old.zip`,
      originalname: 'old.zip',
      size: 3,
    }
    const session = { mode, course_id: f.course.id }
    if (mode === 'update') {
      session.material_id = saveMaterialSession({
        session: { ...session, mode: 'create' },
        user,
        file: originalFile,
        metadata: { title: '原资料' },
      }).id
    }
    const before = db.prepare('SELECT * FROM materials WHERE course_id=?').all(f.course.id)
    const args = {
      session,
      user,
      file: {
        ...originalFile,
        storageKey: `material/${f.course.id}-new.zip`,
        originalname: 'new.zip',
        size: 6,
      },
      metadata: { title: '新资料', description: '说明' },
    }
    const rolledBack = new Error('完成回调失败')
    assert.throws(
      () =>
        saveMaterialSession({
          ...args,
          onSaved(result) {
            assert.equal(db.inTransaction, true)
            assert.equal(
              db.prepare('SELECT title FROM materials WHERE id=?').get(result.id).title,
              '新资料',
            )
            throw rolledBack
          },
        }),
      (error) => error === rolledBack,
    )
    assert.deepEqual(
      db.prepare('SELECT * FROM materials WHERE course_id=?').all(f.course.id),
      before,
    )
    assert.equal(
      db
        .prepare('SELECT count(*) n FROM file_cleanup_jobs WHERE path=?')
        .get(originalFile.storageKey).n,
      0,
    )
    const completed = []
    const result = saveMaterialSession({
      ...args,
      onSaved(value) {
        completed.push(value)
      },
    })
    assert.deepEqual(completed, [result])
    assert.equal(result.title, '新资料')
    assert.equal(result.file_name, 'new.zip')
    assert.equal(result.file_size, 6)
    assert.equal(
      db.prepare('SELECT count(*) n FROM materials WHERE course_id=?').get(f.course.id).n,
      1,
    )
    assert.equal(
      db
        .prepare('SELECT count(*) n FROM file_cleanup_jobs WHERE path=?')
        .get(originalFile.storageKey).n,
      mode === 'update' ? 1 : 0,
    )
  })
