export function parseChinaTime(value) {
  if (!value) return null
  const timestamp = Date.parse(String(value).replace(' ', 'T') + '+08:00')
  return Number.isFinite(timestamp) ? timestamp : null
}
