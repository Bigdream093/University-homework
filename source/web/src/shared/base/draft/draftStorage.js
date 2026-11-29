export function readDraftText(key) {
  try {
    return globalThis.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeDraftText(key, value) {
  try {
    if (value) globalThis.sessionStorage.setItem(key, value)
    else globalThis.sessionStorage.removeItem(key)
  } catch {}
}

export function readDraftJson(key) {
  try {
    return JSON.parse(globalThis.sessionStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}

export function writeDraftJson(key, value) {
  try {
    if (value) globalThis.sessionStorage.setItem(key, JSON.stringify(value))
    else globalThis.sessionStorage.removeItem(key)
  } catch {}
}
