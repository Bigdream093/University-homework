import {
  api,
  args,
  assert,
  scope,
  session,
  test,
  useChunkUpload,
} from './chunked-upload-test-fixtures.js'
import { clientPolicy } from '../../_shared/web/shared/base/api/apiRequest.js'
clientPolicy.chunkBytes = 4
for (const sent of [0, 4])
  test('上传停滞或响应丢失，先确认进度再保存 sent=' + sent, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const transfer = scope.run(useChunkUpload)
    const started = Promise.withResolvers()
    let calls = 0
    api.post = async (url) => ({ data: url === '/upload-sessions' ? session() : { ok: true } })
    api.put = async (_, blob, options) => {
      calls++
      assert.equal(calls, 1)
      if (sent) options.onUploadProgress({ loaded: sent })
      started.resolve()
      return new Promise((resolve, reject) =>
        options.signal.addEventListener('abort', () => reject(new Error('timeout'))),
      )
    }
    api.get = async () => {
      const data = session()
      data.files[0].uploaded_bytes = 4
      return { data }
    }
    const result = transfer.start(args())
    await started.promise
    t.mock.timers.tick(sent ? 120000 : 90000)
    assert.deepEqual(await result, { ok: true })
    assert.equal(calls, 1)
  })
test('最后保存超时进入待确认，不能盲目重新上传', async () => {
  const transfer = scope.run(useChunkUpload)
  api.put = async () => ({ data: { uploaded_bytes: 4 } })
  api.post = async (url, _, options) => {
    if (url === '/upload-sessions') return { data: session() }
    assert.equal(options.timeout, 120000)
    throw new Error('timeout')
  }
  await assert.rejects(transfer.start(args()), /timeout/)
  assert.equal(transfer.phase.value, 'uncertain')
  assert.equal(transfer.busy.value, false)
  assert.equal(transfer.canRestart.value, false)
})
test('写锁等待中可立即手动暂停', async () => {
  const transfer = scope.run(useChunkUpload)
  api.post = async () => ({ data: session() })
  api.put = async () => {
    throw Object.assign(new Error('busy'), {
      response: { status: 409, data: { code: 'UPLOAD_CHUNK_BUSY' } },
    })
  }
  api.get = async () => ({ data: session() })
  const result = assert.rejects(transfer.start(args()), { code: 'UPLOAD_PAUSED' })
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.match(transfer.state.value, /稍后自动继续/)
  transfer.pause()
  await result
  assert.equal(transfer.canRestart.value, false)
})
