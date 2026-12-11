import test from 'node:test'
import assert from 'node:assert/strict'
import api from '../../_shared/web/shared/base/api/apiRequest.js'
import {
  saveSession,
  readToken,
  readSession,
} from '../../_shared/web/shared/base/session/userSession.js'

test('explicit login marker survives URL changes; concurrent protected 401 redirects once', async () => {
  const names = ['localStorage', 'location', 'window']
  const originals = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name))
  const values = new Map(),
    navigations = []
  const mocks = [
    {
      getItem: (k) => values.get(k),
      setItem: (k, v) => values.set(k, v),
      removeItem: (k) => values.delete(k),
    },
    {
      pathname: '/teacher/courses/1',
      search: '?tab=summary',
      hash: '#list',
      assign: (url) => navigations.push(url),
    },
    { setTimeout: () => 0, dispatchEvent: () => {} },
  ]
  const adapter = api.defaults.adapter
  try {
    names.forEach((name, index) =>
      Object.defineProperty(globalThis, name, { configurable: true, value: mocks[index] }),
    )
    api.defaults.adapter = async (config) => {
      throw { config, response: { status: 401, data: { message: 'denied' } } }
    }
    saveSession('existing-token', { id: 1, role: 'teacher' })
    await assert.rejects(api.post('/renamed-login', {}, { skipSessionExpiry: true }))
    assert.equal(readToken(), 'existing-token')
    assert.deepEqual(navigations, [])

    // A delayed response for a previous login must not clear the current session.
    let rejectOldRequest
    api.defaults.adapter = (config) =>
      new Promise((_, reject) => {
        rejectOldRequest = () => reject({ config, response: { status: 401 } })
      })
    const oldRequest = api.get('/old-request')
    await new Promise((resolve) => setImmediate(resolve))
    // The server can issue the same token for two logins within the same second.
    saveSession('existing-token', { id: 1, role: 'teacher' })
    rejectOldRequest()
    await assert.rejects(oldRequest)
    assert.equal(readToken(), 'existing-token')
    assert.deepEqual(navigations, [])

    const previousTabRequest = api.get('/previous-tab-request')
    await new Promise((resolve) => setImmediate(resolve))
    values.set(
      'hw_session',
      JSON.stringify({ token: 'new-token', user: { id: 2, role: 'student' } }),
    )
    rejectOldRequest()
    await assert.rejects(previousTabRequest)
    assert.equal(readToken(), 'new-token')
    assert.deepEqual(navigations, [])

    const protectedRequests = []
    api.defaults.adapter = async (config) => {
      protectedRequests.push(config)
      throw { config, response: { status: 401 } }
    }
    await Promise.allSettled([api.get('/protected-a'), api.get('/protected-b')])
    assert.deepEqual(
      protectedRequests.map((config) => config.headers.Authorization),
      ['Bearer new-token', 'Bearer new-token'],
    )
    assert.equal(readToken(), '')
    assert.equal(readSession()?.user ?? null, null)
    assert.deepEqual(navigations, [
      '/login?redirect=' + encodeURIComponent('/teacher/courses/1?tab=summary#list'),
    ])
  } finally {
    api.defaults.adapter = adapter
    names.forEach((name, index) =>
      originals[index]
        ? Object.defineProperty(globalThis, name, originals[index])
        : delete globalThis[name],
    )
  }
})
