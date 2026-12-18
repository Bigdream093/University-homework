import { onScopeDispose, ref, watch } from 'vue'
import { readSession } from '../../../_shared/web/shared/base/session/userSession.js'
import {
  readDraftText,
  writeDraftText,
} from '../../../_shared/web/shared/base/draft/draftStorage.js'
import { createDebouncedTask } from '../../../_shared/web/shared/ui/interaction/debounce.js'

export function useSubmitDraft({ assignmentId, content, answerValues, questions }) {
  const draftTask = createDebouncedTask(350)
  const contentBaseline = ref('')
  const draftStatus = ref('')
  const owner = readSession()?.user?.id
  const server = globalThis.location?.origin || ''
  const storage = 'localStorage'

  function ownerKey(id, kind) {
    return `draft:${kind}:${owner || 'guest'}:${id}`
  }

  function submissionKey(id) {
    return owner && server ? `draft:v2:${server}:${owner}:${id}` : null
  }

  function fileKey(id) {
    return ownerKey(id, 'submission-file')
  }

  function persist(id, draft) {
    const key = submissionKey(String(id))
    const legacy = ownerKey(String(id), 'submission')
    const saved = key ? writeDraftText(key, draft, storage) : writeDraftText(legacy, draft)
    if (saved && key) writeDraftText(legacy, '')
    draftStatus.value = !saved && draft ? 'failed' : draft ? 'saved' : ''
    return saved || !draft
  }

  function scheduleContent(value, id = assignmentId()) {
    const draft = value === contentBaseline.value ? '' : value
    draftTask.schedule(() => persist(id, draft))
  }

  function setBaseline(value) {
    draftTask.flush()
    contentBaseline.value = value || ''
    draftStatus.value = ''
  }

  function readContent(id, fallback) {
    const key = submissionKey(String(id))
    const draft =
      (key ? readDraftText(key, storage) : null) ??
      readDraftText(ownerKey(String(id), 'submission'))
    return draft ?? fallback
  }

  function readPreviousFileName(id) {
    return readDraftText(fileKey(String(id)))
  }

  function rememberFileName(id, name) {
    writeDraftText(fileKey(String(id)), name)
  }

  function clearFileName(id) {
    writeDraftText(fileKey(String(id)), '')
  }

  function clearContent(id) {
    draftTask.cancel()
    const key = submissionKey(String(id))
    if (key && !writeDraftText(key, '', storage)) {
      draftStatus.value = 'failed'
    } else {
      draftStatus.value = ''
    }
    writeDraftText(ownerKey(String(id), 'submission'), '')
  }

  function saveDraft(id = assignmentId()) {
    draftTask.cancel()
    if (questions.value.length) content.value = JSON.stringify({ answers: answerValues.value })
    return persist(id, content.value === contentBaseline.value ? '' : content.value)
  }

  function setRequiredAnswer(id, value) {
    answerValues.value = { ...answerValues.value, [id]: value }
    content.value = JSON.stringify({ answers: answerValues.value })
    scheduleContent(content.value)
  }

  watch(content, (value) => {
    if (!questions.value.length) scheduleContent(value)
  })

  onScopeDispose(draftTask.flush)

  return {
    contentBaseline,
    draftStatus,
    setBaseline,
    readContent,
    readPreviousFileName,
    rememberFileName,
    clearFileName,
    clearContent,
    setRequiredAnswer,
    saveDraft,
  }
}
