import test, { beforeEach, afterEach } from 'node:test'

import assert from 'node:assert/strict'

import { effectScope } from 'vue'

import api from '../../_shared/web/shared/base/api/apiRequest.js'

import { useChunkUpload } from '../../_shared/web/shared/files/upload/useChunkUpload.js'

import { intentSignature } from '../../_shared/web/shared/files/upload/useUpload.js'

import { clearSession, saveSession } from '../../_shared/web/shared/base/session/userSession.js'

let scope, originals, methods, cache

beforeEach(() => {
  originals = new Map(
    ['localStorage', 'sessionStorage'].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  )
  cache = new Map()
  const storage = {
    getItem: (key) => cache.get(key) ?? null,
    setItem: (key, value) => cache.set(key, String(value)),
    removeItem: (key) => cache.delete(key),
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => null, setItem() {}, removeItem() {} },
  })
  saveSession('upload-token', { id: 7, role: 'student' })
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: storage })
  methods = Object.fromEntries(
    ['post', 'put', 'get', 'delete', 'request'].map((key) => [key, api[key]]),
  )
  for (const key of Object.keys(methods))
    api[key] = async () => {
      throw Error('Unexpected HTTP ' + key)
    }
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  clearSession()
  Object.assign(api, methods)
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor)
    else delete globalThis[key]
  }
})

const session = () => ({
  id: 'session-1',
  state: 'uploading',
  files: [{ id: 'file-1', file_role: 'source', sort_order: 0, uploaded_bytes: 0 }],
})

const args = () => ({
  kind: 'submission',
  target: { assignment_id: 1 },
  files: [{ role: 'source', file: new File(['once'], 'once.zip', { lastModified: 1 }) }],
})

export {
  test,
  beforeEach,
  afterEach,
  assert,
  effectScope,
  api,
  useChunkUpload,
  intentSignature,
  clearSession,
  saveSession,
  scope,
  originals,
  methods,
  cache,
  session,
  args,
}
