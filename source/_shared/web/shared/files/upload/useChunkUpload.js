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
    lastFallback = null,
    paused = false,
    runId = 0,
    delegated = false
  const canRestart = ref(false)
  const canPause = computed(
    () => busy.value && !delegated && ['preparing', 'uploading'].includes(phase.value),
  )
  const canCancel = computed(
    () =>
      !['idle', 'saving', 'uncertain', 'succeeded', 'conflict', 'cancelled'].includes(phase.value),
  )
  const estimate = ref('')
  let samples = []
  watch(
    [phase, loaded, total],
    ([stage, n, size], [previous]) => {
      const now = Date.now()
      if (stage !== 'uploading' || stage !== previous || n < samples.at(-1)?.n) {
        samples = []
        estimate.value = ''
      }
      if (stage !== 'uploading' || !size || n >= size) {
        estimate.value = ''
        return
      }
      samples.push({ now, n })
      while (samples.length > 2 && now - samples[1].now > 6000) samples.shift()
      const elapsed = now - samples[0].now
      if (elapsed < 500) return
      const rate = ((n - samples[0].n) * 1000) / elapsed
      if (!rate) {
        estimate.value = ''
        return
      }
      const seconds = Math.ceil((size - n) / rate)
      const speed =
        rate >= 1048576 ? (rate / 1048576).toFixed(1) + ' MB/s' : Math.ceil(rate / 1024) + ' KB/s'
      estimate.value =
        speed +
        ' · 预计剩余 ' +
        (seconds >= 60 ? Math.floor(seconds / 60) + ' 分 ' : '') +
        (seconds % 60) +
        ' 秒'
    },
    { flush: 'sync' },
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
    restart = false,
    kind,
    target,
    metadata = {},
    baseVersion = 0,
    files = [],
    fallback: fallbackConfig,
    clientReference: requestedReference,
    onRequestId,
    onSaving,
    resumeSession,
  }) {
    if (restart && !canRestart.value) throw new Error('当前无法重新上传')
    canRestart.value = false
    if (busy.value) throw new Error('当前上传尚未结束')
    const entries = files.filter((item) => item.file),
      bytes = entries.reduce((sum, item) => sum + item.file.size, 0)
    lastFallback = null
    if (!entries.length) {
      lastFallback = {
        url: fallbackConfig?.url,
        reference: requestedReference,
      }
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
    const signature = intentSignature({
      kind,
      target,
      baseVersion,
      metadata,
      files: identity,
    })
    let saved
    try {
      saved = JSON.parse(readState(slot) || 'null')
    } catch {}
    if (resumeSession) {
      if (restart || resumeSession.signature !== signature) {
        const error = new Error('请重新选择原来的源文件和预览图，并保留原来的答案。')
        error.code = 'UPLOAD_RESUME_ORIGINAL'
        throw error
      }
      saved = { id: resumeSession.sessionId, signature, reference: resumeSession.reference }
      writeState(slot, JSON.stringify(saved))
    }
    const sameIntent = saved?.signature === signature
    clientReference =
      resumeSession?.reference ||
      requestedReference ||
      (sameIntent ? saved?.reference : null) ||
      newRequestId()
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
        throw Object.assign(new Error('上传已取消'), {
          code: 'UPLOAD_CANCELLED',
        })
      if (paused) throw Object.assign(new Error('上传已暂停'), { code: 'UPLOAD_PAUSED' })
    }
    const readSessionStatus = async (signal) =>
      (
        await api.get(`/upload-sessions/${sessionId}`, {
          signal,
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
          if (restart && session.state === 'uploading') {
            sessionId = null
            session = null
          } else if (resumeDecision(session) === 'rebuild') {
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
      if (!session && resumeSession) {
        const error = new Error('原上传会话状态已改变，请先查询提交结果。')
        error.code = 'UPLOAD_CHECK_ORIGINAL'
        throw error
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
        writeState(
          slot,
          JSON.stringify({
            id: session.id,
            signature,
            reference: clientReference,
          }),
        )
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
            busySince,
            busyCount = 0,
            failures = 0
          while (!done) {
            let timer
            stopIfRequested()
            try {
              const requestController = new AbortController()
              controller = requestController
              let sent = 0
              const watchProgress = (ms) => {
                clearTimeout(timer)
                timer = setTimeout(() => requestController.abort(), ms)
              }
              watchProgress(90_000)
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
                    if (event.loaded > sent) {
                      sent = event.loaded
                      watchProgress(sent >= chunk.size ? 120_000 : 90_000)
                    }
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
              clearTimeout(timer)
              const status = error.response?.status
              const code = error.response?.data?.code
              if (
                isSubmissionConflict(error) ||
                status === 507 ||
                (status && status < 500 && ![408, 409].includes(status))
              )
                throw error
              const locked =
                status === 409 &&
                (code === 'UPLOAD_CHUNK_BUSY' ||
                  error.response?.data?.message === '该分片正在写入，请稍后重试')
              state.value = locked
                ? '服务器正在写入上一分片，正在等待恢复'
                : '正在确认服务器已保存的进度'
              let latest
              try {
                controller = new AbortController()
                latest = await readSessionStatus(controller.signal)
              } catch (queryError) {
                stopIfRequested()
                const queryStatus = queryError.response?.status
                if (queryStatus && queryStatus < 500 && queryStatus !== 408) throw queryError
              }
              stopIfRequested()
              if (latest) {
                const decision = resumeDecision(latest)
                if (decision !== 'reuse') return settleSession(latest, decision)
                for (const remoteFile of remote) {
                  const fresh = latest.files.find((item) => item.id === remoteFile.id)
                  if (fresh) Object.assign(remoteFile, fresh)
                }
              }
              loaded.value = remote.reduce((sum, item) => sum + item.uploaded_bytes, 0)
              percent.value = Math.round((loaded.value / bytes) * 100)
              if (file.uploaded_bytes !== start) {
                if (file.uploaded_bytes === end) offsetChanges = 0
                else offsetChanges++
                if (offsetChanges <= 3) {
                  done = true
                  break
                }
              }
              let delay
              if (locked) {
                busySince ??= Date.now()
                delay = Math.min(
                  [2000, 4000, 8000, 12000][busyCount++] ?? 15000,
                  90000 - (Date.now() - busySince),
                )
              } else {
                delay = failures < 5 ? 1000 * 2 ** failures++ + Math.random() * 500 : 0
              }
              if (delay <= 0 || offsetChanges > 3) {
                phase.value = 'paused'
                canRestart.value = true
                state.value =
                  (locked
                    ? '服务器仍在写入文件'
                    : status === 409
                      ? '上传位置多次变化'
                      : '上传中断') + '，已保留进度。请继续上传，或重新上传全部文件。'
                throw Object.assign(new Error(state.value, { cause: error }), {
                  code: 'UPLOAD_RECOVERY_PAUSED',
                })
              }
              state.value = locked
                ? '服务器正在写入上一分片，稍后自动继续'
                : '上传中断，已保留进度，正在自动恢复'
              const wake = () => controller?.abort()
              if (!locked) globalThis.addEventListener?.('online', wake)
              await new Promise((resolve) => {
                timer = setTimeout(resolve, delay)
                controller = new AbortController()
                controller.signal.addEventListener('abort', () => resolve(), {
                  once: true,
                })
              })
              if (!locked) globalThis.removeEventListener?.('online', wake)
              stopIfRequested()
            } finally {
              clearTimeout(timer)
              controller = null
            }
          }
          loaded.value = remote.reduce((sum, item) => sum + item.uploaded_bytes, 0)
          percent.value = Math.round((loaded.value / bytes) * 100)
        }
      }
      phase.value = 'saving'
      state.value = '正在校验并保存'
      stopIfRequested()
      onSaving?.({ sessionId, reference: clientReference, signature })
      let result
      try {
        result = (
          await api.post(
            `/upload-sessions/${sessionId}/complete`,
            { metadata },
            { timeout: 120_000, headers: { 'X-Client-Reference': clientReference } },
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

  async function queryResult({ assignmentId, reference, sessionId: exactSessionId }) {
    if (busy.value) return { state: 'processing' }
    if (exactSessionId) {
      const { data } = await api.get(
        `/assignments/${assignmentId}/submission-outcome/${encodeURIComponent(exactSessionId)}`,
        { timeout: 10000, headers: { 'X-Client-Reference': reference } },
      )
      if (['succeeded', 'failed', 'cancelled'].includes(data.state)) {
        const ownSlot = `chunk-upload:${readSession()?.user?.id}:submission:${JSON.stringify({ assignment_id: Number(assignmentId) })}`
        try {
          if (JSON.parse(readState(ownSlot) || 'null')?.id === exactSessionId) clearState(ownSlot)
        } catch {
          // An unreadable resume cache does not invalidate the server result.
        }
      }
      return data
    }
    const target = { assignment_id: Number(assignmentId) }
    const savedSlot = `chunk-upload:${readSession()?.user?.id}:submission:${JSON.stringify(target)}`
    let saved
    try {
      saved = JSON.parse(readState(savedSlot) || 'null')
    } catch {
      return { state: 'unknown' }
    }
    if (saved?.id && saved.reference === reference) {
      const { data } = await api.get(`/upload-sessions/${saved.id}`, {
        headers: { 'X-Client-Reference': reference },
      })
      if (data.state === 'succeeded') {
        const result = JSON.parse(data.result_json)
        if (!result?.id) return { state: 'unknown' }
        clearState(savedSlot)
        pending.value = false
        phase.value = 'succeeded'
        percent.value = 100
        state.value = '已保存'
        return { state: 'succeeded', result }
      }
      if (data.state === 'completing') return { state: 'processing' }
      if (['failed', 'cancelled', 'uploading'].includes(data.state)) return data
      return { state: 'unknown' }
    }
    const fallbackPath = `/assignments/${assignmentId}/submit`
    if (lastFallback?.url !== fallbackPath || lastFallback?.reference !== reference)
      return { state: 'unknown' }
    const fallback = JSON.parse(
      readState(`upload:${readSession()?.user?.id}:${fallbackPath}`) || 'null',
    )
    const key = fallback?.key
    if (!key) return { state: 'unknown' }
    const { data } = await api.get(`/assignments/${assignmentId}/upload-status/${key}`, {
      headers: { 'X-Client-Reference': reference },
    })
    return data
  }

  function resetDisplay() {
    if (busy.value) return
    state.value = ''
    phase.value = 'idle'
    canRestart.value = false
    pending.value = false
  }

  function pause() {
    if (!canPause.value) return
    paused = true
    controller?.abort()
  }
  async function cancel() {
    if (!canCancel.value) return
    if (delegated) return fallbackUpload.cancel()
    canRestart.value = false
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
    canRestart,
    resetDisplay,
    queryResult,
    percent,
    state,
    pending,
    loaded,
    estimate,
    total,
    start,
    pause,
    cancel,
  }
}
