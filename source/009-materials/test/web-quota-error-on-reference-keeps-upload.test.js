import {
  api,
  args,
  assert,
  cache,
  intentSignature,
  scope,
  session,
  test,
  useChunkUpload,
} from './chunked-upload-test-fixtures.js'

test('旧分片会话补写 reference 时遇到配额错误仍可继续上传', async () => {
  const transfer = scope.run(() => useChunkUpload()),
    config = args(),
    originalSetItem = sessionStorage.setItem,
    calls = [],
    identity = config.files.map((item, index) => ({
      role: item.role,
      order: item.order ?? index,
      name: item.file.name,
      size: item.file.size,
      modified: item.file.lastModified,
    })),
    signature = intentSignature({
      kind: config.kind,
      target: config.target,
      baseVersion: config.baseVersion ?? 0,
      metadata: config.metadata ?? {},
      files: identity,
    })
  cache.set(
    'chunk-upload:7:submission:{"assignment_id":1}',
    JSON.stringify({ id: 'session-1', signature }),
  )
  sessionStorage.setItem = () => {
    throw new DOMException('storage full', 'QuotaExceededError')
  }
  api.get = async (url) => {
    calls.push(['get', url])
    return { data: session() }
  }
  api.put = async (url) => {
    calls.push(['put', url])
    return { data: { uploaded_bytes: 4 } }
  }
  api.post = async (url) => {
    calls.push(['post', url])
    return { data: { receipt_no: 'reference-safe' } }
  }
  try {
    assert.equal((await transfer.start(config)).receipt_no, 'reference-safe')
    assert.deepEqual(calls, [
      ['get', '/upload-sessions/session-1'],
      ['put', '/upload-sessions/session-1/files/file-1/chunk'],
      ['post', '/upload-sessions/session-1/complete'],
    ])
    assert.equal(cache.size, 0)
  } finally {
    sessionStorage.setItem = originalSetItem
  }
})
