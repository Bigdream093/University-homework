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
import { clientPolicy } from '../../_shared/web/shared/base/api/apiRequest.js'

clientPolicy.chunkBytes = 4

function httpError(status, message) {
  return Object.assign(new Error(message), { response: { status, data: { message } } })
}

function savedUpload(config) {
  const { file, role } = config.files[0]
  const id = 'session-old'
  const key = `chunk-upload:7:${config.kind}:${JSON.stringify(config.target)}`
  const signature = intentSignature({
    kind: config.kind,
    target: config.target,
    baseVersion: 0,
    metadata: {},
    files: [{ role, order: 0, name: file.name, size: file.size, modified: file.lastModified }],
  })
  cache.set(key, JSON.stringify({ id, signature, reference: 'old-reference' }))
  const remote = session()
  remote.id = id
  return remote
}

for (const archived of [false, true]) {
  test(`恢复已取消的会话时清除旧缓存，课程${archived ? '仍归档' : '可上传'}`, async () => {
    const config = args()
    const transfer = scope.run(useChunkUpload)
    const old = savedUpload(config)
    const result = { receipt_no: 'new-receipt' }
    api.get = async (url) => {
      assert.equal(url, `/upload-sessions/${old.id}`)
      return { data: { ...old, state: 'cancelled', last_error: '课程已归档，上传会话已取消' } }
    }
    api.post = async (url) => {
      if (url === '/upload-sessions') {
        assert.equal(cache.size, 0)
        assert.match(transfer.state.value, /上次上传已取消/)
        if (archived) throw httpError(409, '课程已归档')
        return { data: session() }
      }
      assert.equal(url, '/upload-sessions/session-1/complete')
      return { data: result }
    }
    api.put = async (url) => {
      assert.equal(url, '/upload-sessions/session-1/files/file-1/chunk')
      return { data: { uploaded_bytes: 4 } }
    }

    if (archived) {
      await assert.rejects(transfer.start(config), /课程已归档/)
      assert.equal(transfer.state.value, '课程已归档')
    } else assert.deepEqual(await transfer.start(config), result)
    assert.equal(cache.size, 0)
  })
}

test('创建中的上传被取消后，迟到的响应只用于清理旧会话', async () => {
  const transfer = scope.run(useChunkUpload)
  const creation = Promise.withResolvers()
  const requests = []

  api.post = (url) => {
    requests.push(url)
    assert.equal(url, '/upload-sessions')
    return creation.promise
  }
  api.delete = async (url, options) => {
    requests.push(url)
    assert.equal(options.headers['X-Client-Reference'], 'cancelled-reference')
  }
  const upload = transfer.start({ ...args(), clientReference: 'cancelled-reference' })
  const outcome = assert.rejects(upload, { code: 'UPLOAD_CANCELLED' })
  await transfer.cancel()
  await assert.rejects(transfer.start(args()), /当前上传尚未结束/)
  assert.deepEqual(requests, ['/upload-sessions'])
  assert.equal(transfer.phase.value, 'cancelled')
  creation.resolve({ data: session() })
  await outcome

  assert.deepEqual(requests, ['/upload-sessions', '/upload-sessions/session-1'])
  assert.equal(transfer.phase.value, 'cancelled')
  assert.equal(transfer.pending.value, false)
  assert.equal(transfer.busy.value, false)
  assert.equal(cache.size, 0)
})

test('分片冲突后发现会话已取消，退出并清除缓存', async () => {
  const transfer = scope.run(useChunkUpload)
  api.post = async (url) => {
    assert.equal(url, '/upload-sessions')
    return { data: session() }
  }
  let writes = 0
  api.put = async () => {
    writes += 1
    throw httpError(409, '上传会话当前不可写入')
  }
  api.get = async () => ({
    data: { ...session(), state: 'cancelled', last_error: '课程已归档，上传会话已取消' },
  })

  await assert.rejects(transfer.start(args()), /课程已归档/)
  assert.equal(writes, 1)
  assert.equal(transfer.phase.value, 'failed')
  assert.equal(transfer.pending.value, false)
  assert.equal(cache.size, 0)
})

test('完成请求遇到归档冲突时，清除已取消会话且不再等待结果', async () => {
  const transfer = scope.run(useChunkUpload)
  api.post = async (url) => {
    if (url === '/upload-sessions') return { data: session() }
    assert.equal(url, '/upload-sessions/session-1/complete')
    throw httpError(409, '上传会话已取消')
  }
  api.put = async () => ({ data: { uploaded_bytes: 4 } })
  api.get = async () => ({
    data: { ...session(), state: 'cancelled', last_error: '课程已归档，上传会话已取消' },
  })

  await assert.rejects(transfer.start(args()), /课程已归档/)
  assert.equal(transfer.phase.value, 'failed')
  assert.equal(transfer.pending.value, false)
  assert.equal(cache.size, 0)
})

for (const offset of [0, 2]) {
  test(`分片冲突后偏移从 1 变为 ${offset}，重新切片并上传`, async () => {
    const transfer = scope.run(useChunkUpload)
    const config = args()
    const remote = savedUpload(config)
    let reads = 0
    const chunks = []
    api.get = async () => {
      reads += 1
      return {
        data: {
          ...remote,
          files: [{ ...remote.files[0], uploaded_bytes: reads === 1 ? 1 : offset }],
        },
      }
    }
    api.put = async (_url, body, options) => {
      chunks.push([
        options.headers['Content-Range'],
        await body.text(),
        options.headers['X-Chunk-SHA256'],
      ])
      if (chunks.length === 1) throw httpError(409, `上传位置已变化，请从 ${offset} 继续`)
      return { data: { uploaded_bytes: 4 } }
    }
    api.post = async (url) => {
      assert.equal(url, `/upload-sessions/${remote.id}/complete`)
      return { data: { receipt_no: 'resumed' } }
    }

    assert.equal((await transfer.start(config)).receipt_no, 'resumed')
    assert.deepEqual(
      chunks.map(([range, body]) => [range, body]),
      [
        ['bytes 1-3/4', 'nce'],
        [`bytes ${offset}-3/4`, 'once'.slice(offset)],
      ],
    )
    assert.notEqual(chunks[0][2], chunks[1][2])
    assert.equal(cache.size, 0)
  })
}

test('临时文件不完整返回 410 时丢弃旧进度并显示服务端原因', async () => {
  const transfer = scope.run(useChunkUpload)
  api.post = async (url) => {
    assert.equal(url, '/upload-sessions')
    return { data: session() }
  }
  api.put = async () => {
    throw httpError(410, '上传临时文件不完整，请取消后重新开始上传')
  }

  await assert.rejects(transfer.start(args()), /上传临时文件不完整/)
  assert.match(transfer.state.value, /上传临时文件不完整/)
  assert.equal(transfer.phase.value, 'failed')
  assert.equal(cache.size, 0)
})
