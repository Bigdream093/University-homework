import { assert, createBridge, test } from './desktop-network.js'

test('Tauri bridge: routes download actions and cleans up progress subscriptions', async () => {
  const bridge = createBridge()
  const payload = { requestId: 'download-123456789', endpoint: '/api/materials/7/file' }
  await bridge.window.mohenDesktop.saveDownloadFile(payload)
  await bridge.window.mohenDesktop.pauseDownload(payload.requestId)
  await bridge.window.mohenDesktop.resumeDownload({ requestId: payload.requestId, token: 'token' })
  await bridge.window.mohenDesktop.cancelDownload(payload.requestId)
  await bridge.window.mohenDesktop.openDownloadFolder(payload.requestId)
  await bridge.window.mohenDesktop.openDownloadsFolder()
  await bridge.window.mohenDesktop.dismissDownload(payload.requestId)
  await bridge.window.mohenDesktop.listDownloads()
  await bridge.window.mohenDesktop.listCompletedDownloads('token')
  await bridge.window.mohenDesktop.openCompletedDownloadFolder(payload.requestId, 'token')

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
      'list_completed_downloads',
      'open_completed_download_folder',
    ],
  )
  assert.equal(bridge.calls[0].args.payload.requestId, payload.requestId)
  assert.equal(bridge.calls[2].args.token, 'token')
  assert.equal(bridge.calls[8].args.token, 'token')
  assert.equal(bridge.calls[9].args.requestId, payload.requestId)
  assert.equal(bridge.window.mohenDesktop.supportsCourseSummaryDownload, true)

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
