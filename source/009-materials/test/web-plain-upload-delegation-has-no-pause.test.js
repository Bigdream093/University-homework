import { api, assert, scope, test, useChunkUpload } from './chunked-upload-test-fixtures.js'

test('普通提交委托：同步明确状态且不提供暂停', async () => {
  const transfer = scope.run(() => useChunkUpload())
  api.request = async (config) => {
    assert.equal(transfer.busy.value, true)
    assert.equal(transfer.phase.value, 'uploading')
    assert.equal(transfer.canPause.value, false)
    config.onUploadProgress({ loaded: 4, total: 4 })
    assert.equal(transfer.phase.value, 'saving')
    transfer.state.value = '任意保存提示'
    assert.equal(transfer.canCancel.value, false)
    return { data: { receipt_no: 'legacy-once' } }
  }
  const result = await transfer.start({
    files: [],
    fallback: { url: '/assignments/1/submit', statusUrl: '/assignments/1/upload-status/' },
  })
  assert.equal(result.receipt_no, 'legacy-once')
  assert.equal(transfer.phase.value, 'succeeded')
  assert.equal(transfer.busy.value, false)
})
