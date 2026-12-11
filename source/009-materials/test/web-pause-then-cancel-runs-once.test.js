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

test('立即暂停再取消：阻止重复运行，清除缓存并请求删除会话，不上传或完成', async () => {
  const transfer = scope.run(() => useChunkUpload()),
    config = args(),
    calls = []
  let release
  api.post = (url) => {
    calls.push(['post', url])
    assert.equal(url, '/upload-sessions')
    return new Promise((resolve) => {
      release = () => resolve({ data: session() })
    })
  }
  api.delete = async (url) => {
    calls.push(['delete', url])
    return { data: {} }
  }
  const pending = transfer.start(config)
  const paused = assert.rejects(pending, (error) => error.code === 'UPLOAD_PAUSED')
  await assert.rejects(transfer.start(config), /当前上传尚未结束/)
  transfer.pause()
  release()
  await paused
  assert.equal(transfer.busy.value, false)
  assert.equal(cache.size, 1)
  await transfer.cancel()
  assert.deepEqual(calls, [
    ['post', '/upload-sessions'],
    ['delete', '/upload-sessions/session-1'],
  ])
  assert.equal(cache.size, 0)
  assert.equal(transfer.pending.value, false)
  assert.equal(transfer.state.value, '上传已取消')
})
