import test from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import { runInNewContext } from 'node:vm'

const bridgeSource = fs.readFileSync(
  new URL('../desktop/src-tauri/src/bridge.js', import.meta.url),
  'utf8',
)

function createBridge(handlers = {}) {
  const calls = []
  const alerts = []
  const listeners = new Map()
  const eventHandlers = new Map()
  class ElementStub {
    closest(selector) {
      return selector === 'a[target="_blank"]' ? this.link : null
    }
  }
  class NavigatorStub {
    get userAgent() {
      return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
    }
  }
  const navigator = new NavigatorStub()
  const window = {
    __TAURI__: {
      core: {
        invoke: async (command, args) => {
          calls.push({ command, args })
          return handlers[command]?.(args)
        },
      },
      event: {
        listen: async (name, callback) => {
          eventHandlers.set(name, callback)
          return () => eventHandlers.delete(name)
        },
      },
    },
    addEventListener: (name, callback) => listeners.set(name, callback),
    alert: (message) => alerts.push(message),
    confirm: () => true,
  }

  runInNewContext(bridgeSource.replace('__COURSE_ASSISTANT_VERSION__', '1.8.6'), {
    window,
    navigator,
    Navigator: NavigatorStub,
    Element: ElementStub,
  })

  return { window, navigator, calls, alerts, listeners, eventHandlers, ElementStub }
}

export { test, assert, fs, runInNewContext, bridgeSource, createBridge }
