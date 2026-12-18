;(() => {
  const invoke = window.__TAURI__?.core?.invoke
  const listen = window.__TAURI__?.event?.listen
  if (!invoke) return

  const VERSION = '__COURSE_ASSISTANT_VERSION__'
  try {
    const userAgentGetter = Object.getOwnPropertyDescriptor(Navigator.prototype, 'userAgent')?.get
    if (userAgentGetter) {
      Object.defineProperty(navigator, 'userAgent', {
        configurable: false,
        get: () => `${userAgentGetter.call(navigator)} CourseAssistant/${VERSION}`,
      })
    }
  } catch {
    // Keep the native bridge available if WebView blocks the user-agent override.
  }

  window.kexuDesktop = Object.freeze({
    getSettings: () => invoke('get_settings'),
    testServer: (serverUrl) => invoke('test_server', { input: serverUrl }),
    saveServer: (serverUrl) => invoke('save_server', { input: serverUrl }),
    loginWithSavedPassword: (username) => invoke('login_with_saved_password', { username }),
    getSavedCredentials: () => invoke('get_saved_credentials'),
    saveCredentials: ({ username, password, remember }) =>
      invoke('save_credentials', { credentials: { username, password }, remember }),
    clearCredentials: (username) => invoke('clear_credentials', { username }),
  })

  window.mohenDesktop = Object.freeze({
    supportsCourseSummaryDownload: true,
    supportsSelectedDownload: true,
    saveDownloadFile: (payload) => invoke('start_download', { payload }),
    pauseDownload: (requestId) => invoke('pause_download', { requestId }),
    resumeDownload: ({ requestId, token }) => invoke('resume_download', { requestId, token }),
    cancelDownload: (requestId) => invoke('cancel_download', { requestId }),
    openDownloadFolder: (requestId) => invoke('open_download_folder', { requestId }),
    openDownloadsFolder: () => invoke('open_downloads_folder'),
    dismissDownload: (requestId) => invoke('dismiss_download', { requestId }),
    listDownloads: () => invoke('list_downloads'),
    listCompletedDownloads: (token) => invoke('list_completed_downloads', { token }),
    openCompletedDownloadFolder: (requestId, token) =>
      invoke('open_completed_download_folder', { requestId, token }),
    onDownloadProgress(callback) {
      let unlisten
      let removed = false
      listen?.('download:progress', (event) => callback(event.payload)).then((stop) => {
        if (removed) stop()
        else unlisten = stop
      })
      return () => {
        removed = true
        unlisten?.()
      }
    },
    openServerInBrowser: () =>
      window.kexuDesktop
        .getSettings()
        .then(({ serverUrl }) => invoke('open_external', { url: serverUrl })),
    async checkForUpdates() {
      try {
        const update = await invoke('check_for_updates')
        if (!update.available) {
          window.alert(`当前已是最新版本（${VERSION}）`)
          return
        }
        if (
          window.confirm(
            `发现新版本 ${update.version}。请先保存工作并完成所有上传、提交。\n\n${update.notes || ''}\n\n现在下载并安装吗？`,
          )
        ) {
          await invoke('install_update')
        }
      } catch (error) {
        window.alert(error?.message || String(error || '检查或安装更新失败，请稍后重试。'))
      }
    },
  })

  window.addEventListener(
    'click',
    (event) => {
      const link =
        event.target instanceof Element ? event.target.closest('a[target="_blank"]') : null
      if (!link?.href) return
      event.preventDefault()
      invoke('open_external', { url: link.href }).catch(() => {})
    },
    true,
  )

})()
