const volatileValues = new Map()

// Only the opaque student chunk reference survives closing the window.
function resumable(key) {
  return /^chunk-upload:[1-9]\d*:submission:/.test(key)
}
function savedSession(key) {
  try {
    const entry = JSON.parse(localStorage.getItem(key) || 'null')
    if (
      entry?.expires > Date.now() &&
      /^[a-f0-9-]{36}$/i.test(entry.id) &&
      typeof entry.signature === 'string' &&
      typeof entry.reference === 'string'
    )
      return entry
  } catch {
    // Private browsing can disable local storage.
  }
  return null
}

export function readState(key) {
  if (volatileValues.has(key)) return volatileValues.get(key)
  try {
    const current = sessionStorage.getItem(key)
    if (current || !resumable(key)) return current
    const saved = savedSession(key)
    return saved ? JSON.stringify(saved) : null
  } catch {
    return null
  }
}

export function writeState(key, value) {
  const serialized = String(value)
  if (resumable(key)) {
    try {
      const { id, signature, reference } = JSON.parse(serialized)
      localStorage.setItem(
        key,
        JSON.stringify({ id, signature, reference, expires: Date.now() + 86400000 }),
      )
    } catch {
      // Keep session storage and in-memory recovery available.
    }
  }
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
  if (resumable(key)) {
    try {
      const own = JSON.parse(readState(key) || 'null')
      const saved = savedSession(key)
      if (!saved || saved.id === own?.id) localStorage.removeItem(key)
    } catch {
      // A different tab may still own its resume reference.
    }
  }
  volatileValues.set(key, null)
  try {
    sessionStorage.removeItem(key)
    volatileValues.delete(key)
    return true
  } catch {
    return false
  }
}
