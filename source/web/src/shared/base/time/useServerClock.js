import { onMounted, onUnmounted, ref } from 'vue'
import { parseChinaTime } from './parseChinaTime.js'

function createServerClock(serverTime) {
  const serverTimestamp = parseChinaTime(serverTime) ?? Date.now()
  const clientTimestamp = Date.now()
  return () => serverTimestamp + (Date.now() - clientTimestamp)
}

export function useServerClock() {
  const currentTime = ref(Date.now())
  let readClock = () => Date.now(),
    timer

  function syncServerTime(serverTime) {
    readClock = createServerClock(serverTime)
    currentTime.value = readClock()
  }

  onMounted(() => {
    timer = window.setInterval(() => {
      currentTime.value = readClock()
    }, 60_000)
  })
  onUnmounted(() => window.clearInterval(timer))

  return { currentTime, syncServerTime }
}
