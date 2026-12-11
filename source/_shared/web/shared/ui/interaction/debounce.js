export function createDebouncedTask(delay = 350) {
  let timer = null
  let pendingTask = null

  function cancel() {
    if (timer !== null) globalThis.clearTimeout(timer)
    timer = null
    pendingTask = null
  }

  function flush() {
    if (timer !== null) globalThis.clearTimeout(timer)
    timer = null
    const task = pendingTask
    pendingTask = null
    task?.()
  }

  function schedule(task) {
    if (timer !== null) globalThis.clearTimeout(timer)
    pendingTask = task
    timer = globalThis.setTimeout(flush, delay)
  }

  return { schedule, flush, cancel }
}
