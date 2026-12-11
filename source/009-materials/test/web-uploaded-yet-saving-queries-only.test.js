import {
  api,
  args,
  assert,
  scope,
  session,
  test,
  useChunkUpload,
} from './chunked-upload-test-fixtures.js'

test('已传完但服务器仍在保存：只查询，不重复完成或取消', async () => {
  const transfer = scope.run(() => useChunkUpload()),
    config = args()
  let reads = 0,
    completes = 0
  api.post = async (url) => {
    if (url === '/upload-sessions') return { data: session() }
    completes++
    throw Error('响应丢失')
  }
  api.put = async () => ({ data: { uploaded_bytes: 4 } })
  api.get = async () => ({
    data: {
      ...session(),
      state: ++reads === 1 ? 'completing' : 'succeeded',
      result_json: JSON.stringify({ receipt_no: 'completed-once' }),
    },
  })
  await assert.rejects(transfer.start(config), /响应丢失/)
  await assert.rejects(transfer.start(config), /仍在处理/)
  assert.equal(transfer.phase.value, 'uncertain')
  assert.equal(transfer.canCancel.value, false)
  assert.equal((await transfer.start(config)).receipt_no, 'completed-once')
  assert.equal(completes, 1)
})
