import http from 'node:http'
import path from 'node:path'
import { once } from 'node:events'
import {
  app,
  assert,
  call,
  chunk,
  create,
  fixture,
  fs,
  physicalFile,
  test,
} from '../../_shared/test/_support/upload-sessions.js'
import { createHash } from 'node:crypto'
import { PassThrough } from 'node:stream'
import { setTimeout as delay } from 'node:timers/promises'
import { writeUploadChunk } from '../../_shared/server/shared/files/upload/uploadSessions.js'
import { config } from '../../_app/server/src/config.js'

function send(f, session, stream) {
  return writeUploadChunk({
    sessionId: session.id,
    fileId: session.files[0].id,
    user: f.teacher,
    range: 'bytes 0-2/3',
    chunkHash: createHash('sha256').update('abc').digest('hex'),
    stream,
  })
}
test('半开连接超时后释放锁，原文件断点仍可用，持续慢传不超时', async (t) => {
  const f = await fixture(),
    session = await create(f, 'material', 3)
  const previous = config.uploadChunkIdleMs
  t.after(() => {
    config.uploadChunkIdleMs = previous
  })
  config.uploadChunkIdleMs = 400
  const stream = new PassThrough()
  const timedOut = assert.rejects(send(f, session, stream), {
    status: 408,
    publicCode: 'UPLOAD_CHUNK_IDLE_TIMEOUT',
  })
  stream.write('a')
  const conflict = await chunk(f.teacher, session, 'abc', 'bytes 0-2/3')
  assert.equal(conflict.status, 409)
  assert.equal(conflict.body.code, 'UPLOAD_CHUNK_BUSY')
  await timedOut
  assert.equal(stream.destroyed, true)
  assert.equal(fs.statSync(physicalFile(session)).size, 0)
  const slow = new PassThrough()
  const done = send(f, session, slow)
  slow.write('a')
  await delay(240)
  slow.write('b')
  await delay(240)
  slow.end('c')
  assert.equal((await done).uploaded_bytes, 3)
  assert.equal(fs.readFileSync(physicalFile(session), 'utf8'), 'abc')
})
for (const replace of [true, false])
  test((replace ? '替换' : '取消') + '会话会中止旧接收流并允许新文件上传', async () => {
    const f = await fixture(),
      session = await create(f, 'material', 3)
    const stream = new PassThrough()
    const stopped = assert.rejects(send(f, session, stream), { status: 409 })
    stream.write('a')
    if (!replace) await call(f.teacher, 'delete', '/upload-sessions/' + session.id)
    const next = await create(f, 'material', 3)
    await stopped
    assert.equal(stream.destroyed, true)
    assert.notEqual(next.files[0].id, session.files[0].id)
    assert.equal((await chunk(f.teacher, next, 'abc', 'bytes 0-2/3')).status, 200)
  })

test('HTTP 半开请求超时后可重发同一分片，日志保留文件编号和接收字节数', async (t) => {
  const f = await fixture(),
    session = await create(f, 'material', 3)
  const server = app.listen(0, '127.0.0.1')
  const previous = config.uploadChunkIdleMs
  t.after(() => {
    config.uploadChunkIdleMs = previous
    server.closeAllConnections()
    server.close()
  })
  await once(server, 'listening')
  config.uploadChunkIdleMs = 500
  const fileId = session.files[0].id
  const req = http.request({
    hostname: '127.0.0.1',
    port: server.address().port,
    path: '/api/upload-sessions/' + session.id + '/files/' + fileId + '/chunk',
    method: 'PUT',
    headers: {
      Authorization: 'Bearer ' + f.teacher.token,
      'Content-Length': 3,
      'Content-Type': 'application/octet-stream',
      'Content-Range': 'bytes 0-2/3',
      'X-Chunk-SHA256': createHash('sha256').update('abc').digest('hex'),
    },
  })
  await new Promise((resolve, reject) => {
    req.setTimeout(5000, () => req.destroy(new Error('未能关闭停滞连接')))
    req.on('error', (err) => (err.code === 'ECONNRESET' ? resolve() : reject(err)))
    req.on('response', (res) => {
      res.resume()
      if (res.statusCode === 408) resolve()
      else reject(Error('unexpected ' + res.statusCode))
    })
    req.write('a')
  })
  const folder = path.join(config.dataDir, 'logs')
  let entry
  for (let i = 0; i < 100 && !entry; i++) {
    await delay(20)
    for (const file of fs.readdirSync(folder)) {
      const lines = fs.readFileSync(path.join(folder, file), 'utf8').split('\n').slice(0, -1)
      entry = lines
        .map((line) => JSON.parse(line))
        .find((row) => row.fileId === fileId && row.event === 'UPLOAD_CHUNK_IDLE_TIMEOUT')
      if (entry) break
    }
  }
  assert.equal(entry?.receivedBytes, 1)
  assert.equal(entry?.status, 408)
  assert.equal((await chunk(f.teacher, session, 'abc', 'bytes 0-2/3')).status, 200)
})
