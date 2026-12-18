export function readDraftText(key, storage = 'sessionStorage') {
  try {
    return globalThis[storage].getItem(key)
  } catch {
    return null
  }
}

export function writeDraftText(key, value, storage = 'sessionStorage') {
  try {
    if (value) globalThis[storage].setItem(key, value)
    else globalThis[storage].removeItem(key)
    return true
  } catch {
    return false
  }
}

export function readDraftJson(key) {
  try {
    return JSON.parse(globalThis.sessionStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
