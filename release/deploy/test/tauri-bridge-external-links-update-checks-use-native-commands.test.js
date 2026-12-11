import { assert, createBridge, test } from './desktop-network.js'

test('Tauri bridge: external links and update checks use native commands', async () => {
  const bridge = createBridge({
    get_settings: () => ({ serverUrl: 'http://nas:12345' }),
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
