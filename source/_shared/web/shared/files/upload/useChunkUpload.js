import { computed, ref, watch } from 'vue'
import { sha256 as sha256Compatible } from 'hash-wasm'
import api, { clientPolicy } from '../../base/api/apiRequest.js'
import { readSession } from '../../base/session/userSession.js'
import { readState, clearState, writeState } from './uploadCache.js'
import { intentSignature, isSubmissionConflict, newRequestId, useUpload } from './useUpload.js'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function resumeDecision(session) {
  switch (session.state) {
    case 'uploading':
      return 'reuse'
    case 'failed':
    case 'cancelled':
      return 'rebuild'
    case 'succeeded':
      return 'settled'
    case 'completing':
      return 'pending'
    default:
      throw new Error('服务器返回了未知的上传状态')
  }
}

async function deleteSession(id, reference) {
  if (!id) return
  for (let attempt = 0; ; attempt += 1) {
    try {
      await api.delete(`/upload-sessions/${id}`, {
        headers: { 'X-Client-Reference': reference },
      })
      return
    } catch (error) {
      const { status, data } = error.response ?? {}
      if ([404, 410].includes(status)) return
      const busy = data?.code
        ? data.code === 'UPLOAD_CHUNK_BUSY'
        : data?.message === '分片仍在写入，请稍后取消'
      if (status !== 409 || !busy || attempt >= 2) throw error
      await wait(250 * (attempt + 1))
    }
  }
}

export async function hashChunk(blob, subtle = globalThis.crypto?.subtle) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  if (subtle) {
    try {
      const digest = await subtle.digest('SHA-256', bytes)
      return Array.from(new Uint8Array(digest), (value) =>
        value.toString(16).padStart(2, '0'),
      ).join('')
    } catch {
      // 某些内嵌浏览器虽然暴露 subtle，但在 HTTP 页面上调用仍可能失败。
    }
  }
  // hash-wasm 不依赖安全上下文，让局域网/公网 HTTP 也能计算分片摘要并断点续传。
  return sha256Compatible(bytes)
}

export function useChunkUpload() {
  const busy = ref(false),
    phase = ref('idle'),
    percent = ref(0),
    state = ref(''),
    pending = ref(false),
    loaded = ref(0),
    total = ref(null),
    fallbackUpload = useUpload()
  let controller,
    sessionId,
    slot,
    clientReference,
    paused = false,
    runId = 0,
    delegated = false
  const canPause = computed(
    () => busy.value && !delegated && ['preparing', 'uploading'].includes(phase.value),
  )
  const canCancel = computed(
    () =>
      !['idle', 'saving', 'uncertain', 'succeeded', 'conflict', 'cancelled'].includes(phase.value),
  )
  for (const key of ['busy', 'phase', 'percent', 'state', 'pending', 'loaded', 'total'])
    watch(
      fallbackUpload[key],
      (value) => {
        if (delegated) ({ busy, phase, percent, state, pending, loaded, total })[key].value = value
      },
      { flush: 'sync' },
    )

  async function start({
    kind,
    target,
    metadata = {},
    baseVersion = 0,
    files = [],
    fallback: fallbackConfig,
    clientReference: requestedReference,
    onRequestId,
  }) {
    if (busy.value) throw new Error('当前上传尚未结束')
    const entries = files.filter((item) => item.file),
      bytes = entries.reduce((sum, item) => sum + item.file.size, 0)
    if (!entries.length) {
      delegated = true
      try {
        return await fallbackUpload.run({
          ...fallbackConfig,
          clientReference: requestedReference,
          onRequestId,
        })
      } finally {
        delegated = false
      }
    }
    const identity = entries.map((item, index) => ({
      role: item.role,
      order: item.order ?? index,
      name: item.file.name,
      size: item.file.size,
      modified: item.file.lastModified,
    }))
    slot = `chunk-upload:${readSession()?.user?.id}:${kind}:${JSON.stringify(target)}`
    const signature = intentSignature({ kind, target, baseVersion, metadata, files: identity })
    let saved
    try {
      saved = JSON.parse(readState(slot) || 'null')
    } catch {}
    const sameIntent = saved?.signature === signature
    clientReference = requestedReference || (sameIntent ? saved?.reference : null) || newRequestId()
    onRequestId?.(clientReference)
    if (sameIntent && !saved.reference)
      writeState(slot, JSON.stringify({ ...saved, reference: clientReference }))
    const currentRun = ++runId
    sessionId = sameIntent ? saved.id : null
    paused = false
    busy.value = true
    phase.value = 'preparing'
    pending.value = true
    delegated = false
    total.value = bytes
    loaded.value = 0
    percent.value = 0
    const stopIfRequested = () => {
      if (currentRun !== runId)
        throw Object.assign(new Error('上传已取消'), { code: 'UPLOAD_CANCELLED' })
      if (paused) throw Object.assign(new Error('上传已暂停'), { code: 'UPLOAD_PAUSED' })
    }
    const readSessionStatus = async () =>
      (
        await api.get(`/upload-sessions/${sessionId}`, {
          headers: { 'X-Client-Reference': clientReference },
        })
      ).data
    const settleSession = (session, decision) => {
      if (decision === 'settled') {
        const result = JSON.parse(session.result_json)
        clearState(slot)
        loaded.value = bytes
        percent.value = 100
        pending.value = false
        phase.value = 'succeeded'
        state.value = '已保存'
        return result
      }
      if (decision === 'pending') {
        phase.value = 'uncertain'
        state.value = '服务器仍在处理，结果待确认；请稍后查询/重试'
        throw new Error(state.value)
      }
      clearState(slot)
      phase.value = 'failed'
      throw new Error(
        session.last_error ||
          (session.state === 'cancelled'
            ? '上传会话已取消，请重新上传'
            : '上传会话已失败，请重新上传'),
      )
    }
    try {
      let session, restartMessage
      stopIfRequested()
      if (sessionId) {
        state.value = '正在恢复上次进度'
        try {
          session = await readSessionStatus()
          if (session.state !== 'uploading') sessionId = null
          stopIfRequested()
          if (resumeDecision(session) === 'rebuild') {
            if (session.state === 'cancelled')
              restartMessage = '上次上传已取消，正在重新创建上传会话'
            clearState(slot)
            session = null
          }
        } catch (error) {
          if (![404, 410].includes(error?.response?.status)) throw error
          sessionId = null
          stopIfRequested()
          clearState(slot)
        }
      }
      if (!session) {
        state.value = restartMessage || '正在创建上传会话'
        const payload = {
          kind,
          base_version: baseVersion,
          metadata,
          files: entries.map((item, index) => ({
            client_id: `file-${index}`,
            role: item.role,
            order: item.order ?? index,
            name: item.file.name,
            size: item.file.size,
            mime: item.file.type,
          })),
          ...target,
        }
        // Keep the create response available so a cancelled run can delete its own session.
        session = (
          await api.post('/upload-sessions', payload, {
            headers: { 'X-Client-Reference': clientReference },
          })
        ).data
        sessionId = session.id
        if (currentRun !== runId) stopIfRequested()
        writeState(slot, JSON.stringify({ id: session.id, signature, reference: clientReference }))
      }
      stopIfRequested()
      const decision = resumeDecision(session)
      if (decision !== 'reuse') return settleSession(session, decision)
      const remote = session.files
      loaded.value = Math.min(
        bytes,
        remote.reduce((sum, item) => sum + Number(item.uploaded_bytes || 0), 0),
      )
      percent.value = Math.round((loaded.value / bytes) * 100)
      for (const [index, entry] of entries.entries()) {
        const file = remote.find(
          (item) => item.sort_order === (entry.order ?? index) && item.file_role === entry.role,
        )
        if (!file) throw new Error('服务器文件清单不一致')
        let offsetChanges = 0
        while (file.uploaded_bytes < entry.file.size) {
          stopIfRequested()
          const start = file.uploaded_bytes,
            end = Math.min(start + clientPolicy.chunkBytes, entry.file.size),
            chunk = entry.file.slice(start, end),
            digest = await hashChunk(chunk)
          stopIfRequested()
          let done = false,
            lastError
          for (let attempt = 0; attempt < 3 && !done; attempt += 1) {
            stopIfRequested()
            try {
              const requestController = new AbortController()
              controller = requestController
              phase.value = 'uploading'
              state.value = `正在上传 ${entry.file.name}`
              const committed = remote.reduce((sum, item) => sum + item.uploaded_bytes, 0)
              const response = await api.put(
                `/upload-sessions/${sessionId}/files/${file.id}/chunk`,
                chunk,
                {
                  timeout: 0,
                  signal: requestController.signal,
                  headers: {
                    'Content-Type': 'application/octet-stream',
                    'Content-Range': `bytes ${start}-${end - 1}/${entry.file.size}`,
                    'X-Chunk-SHA256': digest,
                    'X-Client-Reference': clientReference,
                  },
                  onUploadProgress: (event) => {
                    if (currentRun !== runId || paused || controller !== requestController) return
                    loaded.value = Math.min(bytes, committed + event.loaded)
                    percent.value = Math.round((loaded.value / bytes) * 100)
                  },
                },
              )
              stopIfRequested()
              file.uploaded_bytes = response.data.uploaded_bytes
              offsetChanges = 0
              done = true
            } catch (error) {
              stopIfRequested()
              lastError = error
              if (error.response?.status === 409) {
                session = await readSessionStatus()
                stopIfRequested()
                const decision = resumeDecision(session)
                if (decision !== 'reuse') return settleSession(session, decision)
                for (const remoteFile of remote) {
                  const fresh = session.files.find((item) => item.id === remoteFile.id)
                  if (fresh) Object.assign(remoteFile, fresh)
                }
                if (file.uploaded_bytes !== start) {
                  if (++offsetChanges > 3) {
                    phase.value = 'paused'
                    state.value = `上传位置多次变化，已保留进度，请从 ${file.uploaded_bytes} 继续`
                    throw new Error(state.value, { cause: error })
                  }
                  state.value = `上传位置已变化，请从 ${file.uploaded_bytes} 继续`
                  done = true
                  break
                }
              }
              if (
                error.response?.status &&
                error.response.status < 500 &&
                error.response.status !== 409
              )
                throw error
              if (!done && attempt < 2) {
                state.value =
                  error.response?.status === 409
                    ? '服务器正在处理分片，正在重试'
                    : '网络波动，正在重试'
                await wait(2 ** attempt * 1000 + Math.random() * 500)
                stopIfRequested()
              }
            } finally {
              controller = null
            }
          }
          if (!done) {
            phase.value = 'paused'
            state.value =
              lastError.response?.status === 409
                ? '分片暂不可写入，已保留上传进度'
                : '网络不稳定，已保留上传进度'
            throw lastError
          }
          loaded.value = remote.reduce((sum, item) => sum + item.uploaded_bytes, 0)
          percent.value = Math.round((loaded.value / bytes) * 100)
        }
      }
      phase.value = 'saving'
      state.value = '正在校验并保存'
      stopIfRequested()
      let result
      try {
        result = (
          await api.post(
            `/upload-sessions/${sessionId}/complete`,
            { metadata },
            { timeout: 0, headers: { 'X-Client-Reference': clientReference } },
          )
        ).data
      } catch (error) {
        if (
          error.response?.status === 409 &&
          error.response.data?.code !== 'UPLOAD_METADATA_REQUIRED' &&
          !isSubmissionConflict(error)
        ) {
          const latest = await readSessionStatus()
          const decision = resumeDecision(latest)
          if (decision !== 'reuse') return settleSession(latest, decision)
        }
        throw error
      }
      clearState(slot)
      pending.value = false
      phase.value = 'succeeded'
      state.value = '已保存'
      return result
    } catch (error) {
      if (currentRun !== runId) {
        try {
          await deleteSession(sessionId, clientReference)
        } catch {
          state.value = '已停止上传，服务器端的会话清理待确认'
        }
        stopIfRequested()
      }
      if (isSubmissionConflict(error)) {
        phase.value = 'conflict'
        if (slot) clearState(slot)
        pending.value = false
        state.value = '提交冲突，请先刷新确认'
        throw error
      }
      if (error.code === 'UPLOAD_PAUSED') {
        phase.value = 'paused'
        state.value = '已暂停，点击继续即可断点上传'
      } else if ([404, 410].includes(error.response?.status) && sessionId) {
        clearState(slot)
        pending.value = false
        phase.value = 'failed'
        state.value = error.response?.data?.message || '上传会话已失效，请重新上传'
      } else if (
        phase.value === 'saving' &&
        (!error.response?.status || error.response.status >= 500)
      ) {
        pending.value = true
        phase.value = 'uncertain'
        state.value = '保存结果待确认，点击查询/重试'
      } else if (phase.value === 'saving') {
        pending.value = false
        phase.value = 'failed'
        state.value = error.response?.data?.message || error.message || '保存失败，可以重试'
      } else if (!['paused', 'uncertain'].includes(phase.value)) {
        phase.value = 'failed'
        pending.value = false
        state.value = error.response?.data?.message || error.message || '上传失败，可重试'
      }
      throw error
    } finally {
      controller = null
      sessionId = null
      clientReference = null
      delegated = false
      busy.value = false
    }
  }

  function pause() {
    if (!canPause.value) return
    paused = true
    controller?.abort()
  }
  async function cancel() {
    if (!canCancel.value) return
    if (delegated) return fallbackUpload.cancel()
    runId += 1
    controller?.abort()
    let saved
    try {
      saved = slot && JSON.parse(readState(slot) || 'null')
    } catch {}
    if (slot) clearState(slot)
    pending.value = false
    phase.value = 'cancelled'
    state.value = '上传已取消'
    if (busy.value || !saved?.id) return
    busy.value = true
    try {
      await deleteSession(saved.id, saved.reference)
    } catch {
      state.value = '已停止上传，服务器端的会话清理待确认'
    } finally {
      busy.value = false
    }
  }
  return {
    busy,
    phase,
    canPause,
    canCancel,
    percent,
    state,
    pending,
    loaded,
    total,
    start,
    pause,
    cancel,
  }
}
