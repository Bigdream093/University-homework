import { readSession } from '../../../_shared/web/shared/base/session/userSession.js'
import {
  readDraftText,
  writeDraftText,
} from '../../../_shared/web/shared/base/draft/draftStorage.js'

const valid = (value) =>
  [value?.sessionId, value?.reference, value?.signature].every(
    (part) => typeof part === 'string' && part.length > 0 && part.length <= 100,
  )

export function createSubmissionRecovery() {
  const owner = readSession()?.user?.id
  const origin = globalThis.location?.origin
  const volatile = new Map()
  const key = (id) => owner && origin && `submission-confirm:${origin}:${owner}:${id}`

  function stored(id) {
    if (readSession()?.user?.id !== owner || !key(id)) return null
    try {
      const entry = JSON.parse(readDraftText(key(id), 'localStorage') || 'null')
      return valid(entry) ? entry : null
    } catch {
      return null
    }
  }

  function read(id) {
    if (readSession()?.user?.id !== owner) return null
    return stored(id) || volatile.get(id) || null
  }

  function save(id, entry) {
    if (!valid(entry) || readSession()?.user?.id !== owner) return false
    const existing = read(id)
    if (existing && existing.sessionId !== entry.sessionId) {
      const error = new Error('另一个页面仍有提交结果待确认，请先核对原回执。')
      error.code = 'UPLOAD_CHECK_ORIGINAL'
      throw error
    }
    volatile.set(id, entry)
    return persist(id)
  }

  function persist(id) {
    const entry = read(id)
    return Boolean(
      entry && key(id) && writeDraftText(key(id), JSON.stringify(entry), 'localStorage'),
    )
  }

  function clear(id, sessionId) {
    const local = volatile.get(id)
    const saved = stored(id)
    const exactId = sessionId || local?.sessionId
    if (local?.sessionId === exactId) volatile.delete(id)
    if (saved?.sessionId === exactId && saved) writeDraftText(key(id), '', 'localStorage')
  }

  return { read, save, persist, clear }
}
