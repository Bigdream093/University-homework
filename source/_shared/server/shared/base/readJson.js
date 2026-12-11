export function readJson(value, fallback) {
  if (typeof value !== 'string') return fallback
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

export function readJsonObject(value) {
  const parsed = readJson(value, null)
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
}
