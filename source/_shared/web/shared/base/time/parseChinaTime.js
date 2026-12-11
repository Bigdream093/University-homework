export function parseChinaTime(value) {
  if (typeof value !== 'string') return null
  const parts = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2})(\.\d+)?)?$/.exec(value)
  if (!parts) return null
  const [, date, minutes, seconds = '00', fraction = ''] = parts
  const localTime = `${date}T${minutes}:${seconds}`
  const offsetMs = 8 * 60 * 60 * 1000
  const timestamp = Date.parse(`${localTime}${fraction}+08:00`)
  if (!Number.isFinite(timestamp)) return null
  return new Date(timestamp + offsetMs).toISOString().slice(0, 19) === localTime ? timestamp : null
}
