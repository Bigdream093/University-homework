import { onMounted, onUnmounted, ref } from 'vue'
import { parseChinaTime } from './parseChinaTime.js'

export function useServerClock() {
  const currentTime = ref(Date.now())
  let offset = 0,
    timer

  function syncServerTime(serverTime) {
    const timestamp = parseChinaTime(serverTime)
    const localTime = Date.now()
    if (timestamp !== null) offset = timestamp - localTime
    currentTime.value = localTime + offset
  }

  onMounted(() => {
    timer = window.setInterval(() => {
      currentTime.value = Date.now() + offset
    }, 60_000)
  })
  onUnmounted(() => window.clearInterval(timer))

  return { currentTime, syncServerTime }
}
