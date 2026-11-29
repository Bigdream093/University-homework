import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { runInNewContext } from 'node:vm'

const bridgeSource = fs.readFileSync(
  new URL('../../../deploy/desktop/src-tauri/src/bridge.js', import.meta.url),
  'utf8',
)

function createBridge(role, handlers = {}) {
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

  runInNewContext(bridgeSource.replace('__MOHEN_ROLE__', role), {
    window,
    navigator,
    Navigator: NavigatorStub,
    Element: ElementStub,
  })

  return { window, navigator, calls, alerts, listeners, eventHandlers, ElementStub }
}

test('Tauri bridge: publishes the configured role and routes credential commands', async () => {
  const bridge = createBridge('teacher', {
    get_settings: () => ({ role: 'teacher', serverUrl: 'http://nas:34567' }),
    test_server: ({ input }) => ({ ok: true, serverUrl: input }),
    save_server: ({ input }) => ({ ok: true, serverUrl: input }),
    get_saved_credentials: () => ({ available: true, credentials: null }),
  })

  assert.match(bridge.navigator.userAgent, /KexuTeacher\/1\.8\.6/)
  assert.deepEqual(await bridge.window.kexuDesktop.getSettings(), {
    role: 'teacher',
    serverUrl: 'http://nas:34567',
  })
  assert.deepEqual(await bridge.window.kexuDesktop.testServer('http://nas:34567'), {
    ok: true,
    serverUrl: 'http://nas:34567',
  })
  await bridge.window.kexuDesktop.saveCredentials({
    username: 'teacher',
    password: 'secret',
    remember: true,
  })
  await bridge.window.kexuDesktop.clearCredentials('teacher')

  assert.deepEqual(
    bridge.calls.map(({ command }) => command),
    ['get_settings', 'test_server', 'save_credentials', 'clear_credentials'],
  )
  assert.equal(bridge.calls[2].args.credentials.username, 'teacher')
  assert.equal(bridge.calls[2].args.remember, true)
  assert.equal(bridge.calls[3].args.username, 'teacher')
})

test('Tauri bridge: routes download actions and cleans up progress subscriptions', async () => {
  const bridge = createBridge('student')
  const payload = { requestId: 'download-123456789', endpoint: '/api/materials/7/file' }
  await bridge.window.mohenDesktop.saveDownloadFile(payload)
  await bridge.window.mohenDesktop.pauseDownload(payload.requestId)
  await bridge.window.mohenDesktop.resumeDownload({ requestId: payload.requestId, token: 'token' })
  await bridge.window.mohenDesktop.cancelDownload(payload.requestId)
  await bridge.window.mohenDesktop.openDownloadFolder(payload.requestId)
  await bridge.window.mohenDesktop.openDownloadsFolder()
  await bridge.window.mohenDesktop.dismissDownload(payload.requestId)
  await bridge.window.mohenDesktop.listDownloads()

  assert.deepEqual(
    bridge.calls.map(({ command }) => command),
    [
      'start_download',
      'pause_download',
      'resume_download',
      'cancel_download',
      'open_download_folder',
      'open_downloads_folder',
      'dismiss_download',
      'list_downloads',
    ],
  )
  assert.equal(bridge.calls[0].args.payload.requestId, payload.requestId)
  assert.equal(bridge.calls[2].args.token, 'token')

  let progress
  const unsubscribe = bridge.window.mohenDesktop.onDownloadProgress((value) => {
    progress = value
  })
  await Promise.resolve()
  const view = { requestId: payload.requestId, state: 'paused' }
  bridge.eventHandlers.get('download:progress')({ payload: view })
  assert.equal(progress, view)
  unsubscribe()
  await Promise.resolve()
  assert.equal(bridge.eventHandlers.size, 0)
})

test('Tauri bridge: external links and update checks use native commands', async () => {
  const bridge = createBridge('student', {
    get_settings: () => ({ serverUrl: 'http://nas:34567' }),
    check_for_updates: () => ({ available: false }),
  })
  const link = { href: 'https://example.org/help' }
  const target = new bridge.ElementStub()
  target.link = link
  let prevented = false
  bridge.listeners.get('click')({
    target,
    preventDefault: () => {
      prevented = true
    },
  })
  await bridge.window.mohenDesktop.openServerInBrowser()
  await bridge.window.mohenDesktop.checkForUpdates()
  await Promise.resolve()

  assert.equal(prevented, true)
  assert.deepEqual(
    bridge.calls.map(({ command }) => command),
    ['open_external', 'get_settings', 'open_external', 'check_for_updates'],
  )
  assert.deepEqual(bridge.alerts, ['当前已是最新版本（1.8.6）'])
})

test('Tauri capabilities explicitly allow only the commands each window needs', () => {
  const root = new URL('../../../deploy/desktop/src-tauri/capabilities/', import.meta.url)
  const setup = JSON.parse(fs.readFileSync(new URL('setup.json', root), 'utf8'))
  const remote = JSON.parse(fs.readFileSync(new URL('remote-main.json', root), 'utf8'))

  assert.deepEqual(setup.permissions, [
    'core:default',
    'allow-get-settings',
    'allow-test-server',
    'allow-save-server',
  ])
  assert.ok(remote.permissions.includes('core:event:allow-listen'))
  assert.ok(remote.permissions.includes('allow-start-download'))
  assert.ok(remote.permissions.includes('allow-install-update'))
  assert.ok(!setup.permissions.includes('allow-start-download'))
})
