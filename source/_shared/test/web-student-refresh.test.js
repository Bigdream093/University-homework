import assert from 'node:assert/strict'
import test from 'node:test'
import { createRenderer, h, nextTick, ref } from 'vue'
import { useRefresh } from '../web/shared/ui/list/useRefresh.js'

test('课程刷新合并频繁焦点事件，停用栏目不请求，仍按周期刷新', async (t) => {
  const active = ref(false)
  const events = new Map()
  let interval,
    calls = 0,
    now = 0
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const window = {
    setInterval: (...args) => setInterval(...args),
    clearInterval: (...args) => clearInterval(...args),
    addEventListener: (event, callback) => events.set(event, callback),
    removeEventListener: (event) => events.delete(event),
  }
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: window },
    document: { configurable: true, value: { ...window, hidden: false } },
  })
  let dispose
  t.after(() => {
    dispose?.()
    for (const [key, descriptor] of [
      ['window', windowDescriptor],
      ['document', documentDescriptor],
    ]) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
  t.mock.method(globalThis, 'setInterval', (callback) => {
    interval = callback
    return 1
  })
  t.mock.method(globalThis, 'clearInterval', () => {
    interval = null
  })
  t.mock.method(Date, 'now', () => now)
  const { createApp } = createRenderer({
    createElement: () => ({}),
    insert() {},
    remove() {},
  })
  const app = createApp({
    setup() {
      useRefresh(() => ++calls, { active: () => active.value, minInterval: 15000 })
      return () => h('div')
    },
  })
  app.mount({})
  dispose = () => app.unmount()
  const settle = async () => {
    await nextTick()
    await new Promise((resolve) => setImmediate(resolve))
  }

  await settle()
  assert.equal(calls, 0)
  active.value = true
  await settle()
  assert.equal(calls, 1)
  await events.get('focus')()
  await events.get('visibilitychange')()
  assert.equal(calls, 1)
  active.value = false
  now = 60000
  await interval()
  assert.equal(calls, 1)
  active.value = true
  await settle()
  assert.equal(calls, 2)
  now = 120000
  await interval()
  assert.equal(calls, 3)
})
