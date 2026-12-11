const dismissals = new Set(['cancel', 'close'])

export function isDialogDismissal(error) {
  return dismissals.has(error) || dismissals.has(error?.message)
}
