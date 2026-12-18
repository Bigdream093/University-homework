import { config } from '../../../../../_app/server/src/config.js'
import { httpError } from '../../base/httpError.js'

const activeFiles = new Map()
export const hasWriter = (id) => [...activeFiles.values()].some((lock) => lock.sessionId === id)
export function stopReceiving(id) {
  for (const lock of activeFiles.values()) {
    if (lock.sessionId === id)
      lock.abort(httpError(409, '上传会话已取消', { publicCode: 'UPLOAD_SESSION_NOT_WRITABLE' }))
  }
}

export function acquireWriter(sessionId, fileId, stream, response) {
  if (activeFiles.has(fileId))
    throw httpError(409, '该分片正在写入，请稍后重试', { publicCode: 'UPLOAD_CHUNK_BUSY' })
  const controller = new AbortController()
  let timer
  const lock = {
    sessionId,
    signal: controller.signal,
    receiving: true,
    received: 0,
    startedAt: Date.now(),
    abort(reason) {
      if (lock.receiving) {
        reason.uploadProgress = {
          receivedBytes: lock.received,
          durationMs: Date.now() - lock.startedAt,
        }
        controller.abort(reason)
      }
    },
    progress(bytes) {
      lock.received += bytes
      timer.refresh()
    },
    finishReceiving() {
      lock.receiving = false
      clearTimeout(timer)
      stream.off('close', disconnected)
      response?.off('close', disconnected)
    },
    release() {
      lock.finishReceiving()
      if (activeFiles.get(fileId) === lock) activeFiles.delete(fileId)
    },
  }
  function disconnected() {
    if (!stream.readableEnded && !stream.complete)
      lock.abort(httpError(408, '上传连接已中断', { publicCode: 'UPLOAD_CHUNK_ABORTED' }))
  }
  activeFiles.set(fileId, lock)
  stream.once('close', disconnected)
  response?.once('close', disconnected)
  timer = setTimeout(
    () =>
      lock.abort(
        httpError(408, '分片接收超时，请继续上传', { publicCode: 'UPLOAD_CHUNK_IDLE_TIMEOUT' }),
      ),
    config.uploadChunkIdleMs,
  )
  if (stream.destroyed || response?.destroyed) disconnected()
  return lock
}
