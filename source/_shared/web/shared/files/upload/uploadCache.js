const volatileValues = new Map()

export function readState(key) {
  if (volatileValues.has(key)) return volatileValues.get(key)
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeState(key, value) {
  const serialized = String(value)
  volatileValues.set(key, serialized)
  try {
    sessionStorage.setItem(key, serialized)
    volatileValues.delete(key)
    return true
  } catch {
    return false
  }
}

export function clearState(key) {
  volatileValues.set(key, null)
  try {
    sessionStorage.removeItem(key)
    volatileValues.delete(key)
    return true
  } catch {
    return false
  }
}
