import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, ref } from 'vue'
import { useSubmitDraft } from '../web/behaviors/useSubmitDraft.js'
import { clearSession, saveSession } from '../../_shared/web/shared/base/session/userSession.js'

test('文字草稿跨页面保留、按账号和服务器隔离，并报告写入失败', (t) => {
  const values = new Map()
  let fail = false
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (fail) throw new Error('quota')
      values.set(key, value)
    },
    removeItem: (key) => values.delete(key),
  }
  const originals = Object.fromEntries(
    ['location', 'localStorage', 'sessionStorage'].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  )
  for (const [key, value] of Object.entries({
    location: { origin: 'http://course.test' },
    localStorage: storage,
    sessionStorage: storage,
  })) {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    })
  }
  const scopes = []
  t.after(() => {
    scopes.forEach((scope) => scope.stop())
    clearSession()
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
  const open = (id) => {
    saveSession('test-token', { id, role: 'student' })
    const scope = effectScope()
    scopes.push(scope)
    return scope.run(() =>
      useSubmitDraft({
        assignmentId: () => 1,
        content: ref(''),
        answerValues: ref({}),
        questions: ref([{ id: 'q' }]),
      }),
    )
  }
  const first = open(17)
  first.setRequiredAnswer('q', '草稿内容')
  assert.equal(first.saveDraft(), true)
  assert.equal(first.draftStatus.value, 'saved')
  scopes[0].stop()
  assert.match(open(17).readContent(1, ''), /草稿内容/)
  assert.equal(open(18).readContent(1, ''), '')
  globalThis.location.origin = 'http://other.test'
  assert.equal(open(17).readContent(1, ''), '')
  globalThis.location.origin = 'http://course.test'
  const current = open(17)
  current.setRequiredAnswer('q', '新文字')
  fail = true
  assert.equal(current.saveDraft(), false)
  assert.equal(current.draftStatus.value, 'failed')
  fail = false
  current.clearContent(1)
  assert.equal(open(17).readContent(1, ''), '')
})
