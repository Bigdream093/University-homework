import { assert, fs, test } from './desktop-network.js'

test('Tauri capabilities explicitly allow only the commands each window needs', () => {
const root = new URL('../desktop/src-tauri/capabilities/', import.meta.url)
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
  for (const command of ['allow-list-completed-downloads', 'allow-open-completed-download-folder']) {
    assert.ok(remote.permissions.includes(command))
    assert.ok(!setup.permissions.includes(command))
  }
})
