import {
  api,
  args,
  assert,
  cache,
  scope,
  session,
  test,
  useChunkUpload,
} from './chunked-upload-test-fixtures.js'

test('完成时需要重新提供信息：提示后保留会话，重试无需重传分片', async () => {
  const transfer = scope.run(() => useChunkUpload())
  const config = args()
  const calls = []
  const message = '上传进度仍保留，请重新提供作业或资料信息后继续'
  const result = { receipt_no: 'receipt-recovered' }
  let attempts = 0
  api.post = async (url) => {
    calls.push(['post', url])
    if (url === '/upload-sessions') return { data: session() }
    if (++attempts === 1) {
      throw Object.assign(new Error(message), {
        response: { status: 409, data: { code: 'UPLOAD_METADATA_REQUIRED', message } },
      })
    }
    return { data: result }
  }
  api.put = async (url) => {
    calls.push(['put', url])
    return { data: { uploaded_bytes: 4 } }
  }
  api.get = async (url) => {
    calls.push(['get', url])
    const current = session()
    current.files[0].uploaded_bytes = 4
    return { data: current }
  }

  await assert.rejects(transfer.start(config), /上传进度仍保留/)
  assert.equal(transfer.state.value, message)
  assert.equal(cache.size, 1)
  assert.deepEqual(await transfer.start(config), result)
  assert.deepEqual(calls, [
    ['post', '/upload-sessions'],
    ['put', '/upload-sessions/session-1/files/file-1/chunk'],
    ['post', '/upload-sessions/session-1/complete'],
    ['get', '/upload-sessions/session-1'],
    ['post', '/upload-sessions/session-1/complete'],
  ])
  assert.equal(cache.size, 0)
})

test('最终保存失败：相同内容重试会新建会话并重新上传', async () => {
  const transfer = scope.run(() => useChunkUpload()),
    config = args(),
    calls = [],
    result = { submit_count: 1, receipt_no: 'receipt-retry' }
  let created = 0,
    failed = false
  const rejected = (status, message) =>
    Object.assign(new Error(message), { response: { status, data: { message } } })
  api.post = async (url) => {
    calls.push(['post', url])
    if (url === '/upload-sessions') return { data: { ...session(), id: `session-${++created}` } }
    if (url === '/upload-sessions/session-1/complete') {
      const status = failed ? 410 : 400
      failed = true
      throw rejected(status, '上传会话已失败，请重新提交')
    }
    if (url === '/upload-sessions/session-2/complete') return { data: result }
    throw Error('Unexpected URL ' + url)
  }
  api.put = async (url) => {
    calls.push(['put', url])
    return { data: { uploaded_bytes: 4 } }
  }
  api.get = async (url) => {
    calls.push(['get', url])
    return {
      data: {
        ...session(),
        state: 'failed',
        files: [{ ...session().files[0], uploaded_bytes: 4 }],
      },
    }
  }
  await assert.rejects(transfer.start(config), /上传会话已失败/)
  assert.deepEqual(await transfer.start(config), result)
  assert.deepEqual(calls, [
    ['post', '/upload-sessions'],
    ['put', '/upload-sessions/session-1/files/file-1/chunk'],
    ['post', '/upload-sessions/session-1/complete'],
    ['get', '/upload-sessions/session-1'],
    ['post', '/upload-sessions'],
    ['put', '/upload-sessions/session-2/files/file-1/chunk'],
    ['post', '/upload-sessions/session-2/complete'],
  ])
  assert.equal(cache.size, 0)
  assert.equal(transfer.pending.value, false)
  assert.equal(transfer.busy.value, false)
})
