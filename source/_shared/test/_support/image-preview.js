import test, { afterEach, beforeEach } from 'node:test'

import assert from 'node:assert/strict'

import { ref } from 'vue'

import api from '../../web/shared/base/api/apiRequest.js'

import { readToken, saveSession } from '../../web/shared/base/session/userSession.js'

import { loadPreviewBlob } from '../../web/shared/files/preview/images.js'

import {
  mountView,
  nodes,
  button,
  click,
  settle,
  storage,
  textOf,
} from '../../../_app/test/web/helpers/view-harness.js'

const png = new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])], {
  type: 'application/octet-stream',
})

const originalAdapter = api.defaults.adapter

let sessionNumber = 0

beforeEach(() => {
  globalThis.localStorage = storage()
  globalThis.location = { origin: 'http://localhost' }
  saveSession(`preview-test-token-${++sessionNumber}`, { id: 1, role: 'teacher' })
})

afterEach(() => {
  api.defaults.adapter = originalAdapter
  delete globalThis.localStorage
  delete globalThis.location
})

function mock(handler) {
  const requests = []
  api.defaults.adapter = async (config) => {
    requests.push(config)
    try {
      const data = await handler(config)
      return { data, status: 200, statusText: 'OK', headers: {}, config }
    } catch (error) {
      error.config ||= config
      throw error
    }
  }
  return requests
}

const reject = (status) => {
  throw Object.assign(new Error('HTTP ' + status), { response: { status } })
}

export {
  test,
  assert,
  ref,
  readToken,
  saveSession,
  loadPreviewBlob,
  mountView,
  nodes,
  button,
  click,
  settle,
  textOf,
  png,
  mock,
  reject,
}
