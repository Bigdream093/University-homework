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

test('创建分片会话后 sessionStorage 配额耗尽不会中断当前上传', async () => {
  const transfer = scope.run(() => useChunkUpload()),
    originalSetItem = sessionStorage.setItem,
    calls = [],
    result = { receipt_no: 'quota-safe' }
  sessionStorage.setItem = () => {
    throw new DOMException('storage full', 'QuotaExceededError')
  }
  api.post = async (url) => {
    calls.push(['post', url])
    return url === '/upload-sessions' ? { data: session() } : { data: result }
  }
  api.put = async (url) => {
    calls.push(['put', url])
    return { data: { uploaded_bytes: 4 } }
  }
  try {
    assert.deepEqual(await transfer.start(args()), result)
    assert.deepEqual(calls, [
      ['post', '/upload-sessions'],
      ['put', '/upload-sessions/session-1/files/file-1/chunk'],
      ['post', '/upload-sessions/session-1/complete'],
    ])
    assert.equal(cache.size, 0)
  } finally {
    sessionStorage.setItem = originalSetItem
  }
})
