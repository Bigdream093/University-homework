import { onMounted, onUnmounted, watch } from 'vue'
export function useRefresh(
  load,
  { active = () => true, minInterval = 0, interval = 60000, immediate = true } = {},
) {
  let timer, pending
  let lastStart = -Infinity
  const refresh = () => {
    if (!active() || document.hidden || pending) return pending
    const now = Date.now()
    if (now - lastStart < minInterval) return
    lastStart = now
    pending = Promise.resolve()
      .then(load)
      .catch(() => {})
      .finally(() => {
        pending = null
      })
    return pending
  }
  watch(active, (value) => {
    if (value && immediate) refresh()
  })
  onMounted(() => {
    if (immediate) refresh()
    timer = window.setInterval(refresh, interval)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
  })
  onUnmounted(() => {
    window.clearInterval(timer)
    window.removeEventListener('focus', refresh)
    document.removeEventListener('visibilitychange', refresh)
  })
}
