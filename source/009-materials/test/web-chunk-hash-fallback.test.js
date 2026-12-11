import test from 'node:test'
import assert from 'node:assert/strict'
import { hashChunk } from '../../_shared/web/shared/files/upload/useChunkUpload.js'

test('分片摘要：WebCrypto 调用抛错时生成标准 SHA-256', async () => {
  assert.equal(
    await hashChunk(new Blob(['abc']), {
      digest: async () => {
        throw new Error('insecure context')
      },
    }),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
})

test('分片摘要：WebCrypto 缺失时生成标准 SHA-256', async () => {
  assert.equal(
    await hashChunk(new Blob(['abc']), null),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
})
