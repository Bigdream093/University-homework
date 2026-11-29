// Validate business responses before they enter reactive page state.
export const record = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
export const finite = (value) =>
  (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
  Number.isFinite(Number(value))
export const positiveId = (value) =>
  finite(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0
export const statuses = new Set(['submitted', 'returned', 'graded'])
export function invalid(name) {
  throw new Error(`${name}返回格式异常，请刷新重试或检查服务器版本`)
}
