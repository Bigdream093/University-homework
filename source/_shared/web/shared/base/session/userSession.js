import { shallowRef } from 'vue'

const SESSION_KEY = 'hw_session'
const LEGACY_TOKEN_KEY = 'hw_token'
const LEGACY_USER_KEY = 'hw_user'
const session = shallowRef(null)
let storedSession = null

export const readSession = () => session.value
export const readToken = () => session.value?.token ?? ''

function validSession(value) {
  return (
    typeof value?.token === 'string' &&
    value.token.trim() !== '' &&
    Number.isSafeInteger(value.user?.id) &&
    value.user.id > 0 &&
    ['teacher', 'student'].includes(value.user.role)
  )
}

function removeStoredValue(key) {
  try {
    localStorage.removeItem(key)
  } catch {
    // Browser storage can be unavailable while the in-memory session still works.
  }
}

function removeLegacySession() {
  removeStoredValue(LEGACY_TOKEN_KEY)
  removeStoredValue(LEGACY_USER_KEY)
}

export function saveSession(token, user) {
  const value = { token, user }
  if (!validSession(value)) throw new Error('服务器返回的登录信息不完整，请重试')
  try {
    const serialized = JSON.stringify(value)
    localStorage.setItem(SESSION_KEY, serialized)
    storedSession = serialized
    removeLegacySession()
  } catch {
    // A failed write must not restore a previous account on the next page load.
    removeStoredValue(SESSION_KEY)
    removeLegacySession()
    storedSession = null
  }
  session.value = value
}

export function restoreSession() {
  try {
    const serialized = localStorage.getItem(SESSION_KEY)
    if (serialized != null) {
      const value = JSON.parse(serialized)
      if (validSession(value)) {
        if (serialized !== storedSession) session.value = value
        storedSession = serialized
        return
      }
    } else {
      const token = localStorage.getItem(LEGACY_TOKEN_KEY)
      const user = JSON.parse(localStorage.getItem(LEGACY_USER_KEY) || 'null')
      if (validSession({ token, user })) {
        saveSession(token, user)
        return
      }
    }
  } catch {
    // A malformed or unavailable session is treated as signed out on startup.
  }
  clearSession()
}

export function clearSession(expected) {
  if (expected !== undefined) {
    if (expected !== session.value) return false
    try {
      // A different tab may have saved a new session before its storage event arrives.
      if ((localStorage.getItem(SESSION_KEY) ?? null) !== storedSession) {
        restoreSession()
        return false
      }
    } catch {
      // The request can still invalidate the in-memory session without browser storage.
    }
  }
  session.value = null
  storedSession = null
  removeStoredValue(SESSION_KEY)
  removeLegacySession()
  return true
}

export function initializeSession() {
  restoreSession()
  window.addEventListener('storage', (event) => {
    if (event.storageArea === localStorage && (event.key === SESSION_KEY || event.key === null))
      restoreSession()
  })
}
