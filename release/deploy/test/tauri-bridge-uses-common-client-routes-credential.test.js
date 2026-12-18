import { assert, createBridge, test } from './desktop-network.js'

test('Tauri bridge: uses a common desktop identity and routes credential commands', async () => {
  const bridge = createBridge({
    get_settings: () => ({ productName: '课程助手', serverUrl: 'http://nas:12345' }),
    test_server: ({ input }) => ({ ok: true, serverUrl: input }),
    save_server: ({ input }) => ({ ok: true, serverUrl: input }),
    get_saved_credentials: () => ({ available: true, credentials: null }),
  })

  assert.match(bridge.navigator.userAgent, /CourseAssistant\/1\.8\.6/)
  assert.deepEqual(await bridge.window.kexuDesktop.getSettings(), {
    productName: '课程助手',
    serverUrl: 'http://nas:12345',
  })
  assert.deepEqual(await bridge.window.kexuDesktop.testServer('http://nas:12345'), {
    ok: true,
    serverUrl: 'http://nas:12345',
  })
  await bridge.window.kexuDesktop.saveCredentials({
    username: 'teacher',
    password: 'secret',
    remember: true,
  })
  await bridge.window.kexuDesktop.loginWithSavedPassword('teacher')
  await bridge.window.kexuDesktop.clearCredentials('teacher')

  assert.deepEqual(
    bridge.calls.map(({ command }) => command),
    ['get_settings', 'test_server', 'save_credentials', 'login_with_saved_password', 'clear_credentials'],
  )
  assert.equal(bridge.calls[2].args.credentials.username, 'teacher')
  assert.equal(bridge.calls[2].args.remember, true)
  assert.deepEqual(Object.keys(bridge.calls[3].args), ['username'])
  assert.equal(bridge.calls[4].args.username, 'teacher')
})
