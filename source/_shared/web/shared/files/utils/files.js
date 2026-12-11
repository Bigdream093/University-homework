export function formatFileSize(bytes) {
  if (!Number.isFinite(Number(bytes)) || Number(bytes) < 0) return ''
  if (Number(bytes) === 0) return '0B'
  bytes = Number(bytes)
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)}G`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)}M`
  return `${Math.max(1, Math.round(bytes / 1024))}K`
}
