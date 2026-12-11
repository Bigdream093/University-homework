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

test('分片完成响应丢失：重试查询已完成会话，不重建、不重传、不再次完成', async () => {
  const transfer = scope.run(() => useChunkUpload()),
    config = args(),
    calls = []
  const result = { submit_count: 1, receipt_no: 'receipt-1' }
  api.post = async (url) => {
    calls.push(['post', url])
    if (url === '/upload-sessions') return { data: session() }
    if (url === '/upload-sessions/session-1/complete') throw Error('完成响应丢失')
    throw Error('Unexpected URL ' + url)
  }
  api.put = async (url) => {
    calls.push(['put', url])
    return { data: { uploaded_bytes: 4 } }
  }
  api.get = async (url) => {
    calls.push(['get', url])
    return { data: { ...session(), state: 'succeeded', result_json: JSON.stringify(result) } }
  }
  await assert.rejects(transfer.start(config), /完成响应丢失/)
  assert.equal(transfer.busy.value, false)
  assert.equal(transfer.pending.value, true)
  assert.equal(transfer.phase.value, 'uncertain')
  transfer.state.value = '修改显示文字不影响状态'
  assert.equal(transfer.canCancel.value, false)
  await transfer.cancel()
  assert.equal(cache.size, 1)
  assert.deepEqual(await transfer.start(config), result)
  assert.deepEqual(calls, [
    ['post', '/upload-sessions'],
    ['put', '/upload-sessions/session-1/files/file-1/chunk'],
    ['post', '/upload-sessions/session-1/complete'],
    ['get', '/upload-sessions/session-1'],
  ])
  assert.equal(cache.size, 0)
  assert.equal(transfer.busy.value, false)
  assert.equal(transfer.pending.value, false)
})
