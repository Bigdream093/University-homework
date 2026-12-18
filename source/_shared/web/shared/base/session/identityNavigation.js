const PASSWORD_CHANGE_NOTICE = 'course-assistant.password-change-notice'

export function isDesktopWindow() {
  return Boolean(window.kexuDesktop || window.mohenDesktop || window.__TAURI__)
}

export function replaceWithIdentityPage(router, target) {
  // A real document navigation keeps WebView2 and the identity page in sync.
  location.replace(router.resolve(target).href)
}

export function savePasswordChangeNotice(localUpdateFailed) {
  try {
    sessionStorage.setItem(
      PASSWORD_CHANGE_NOTICE,
      localUpdateFailed ? 'local-update-failed' : 'changed',
    )
    return true
  } catch {
    return false
  }
}

export function consumePasswordChangeNotice() {
  try {
    const value = sessionStorage.getItem(PASSWORD_CHANGE_NOTICE)
    sessionStorage.removeItem(PASSWORD_CHANGE_NOTICE)
    return ['local-update-failed', 'changed'].includes(value) ? value : null
  } catch {
    return null
  }
}
