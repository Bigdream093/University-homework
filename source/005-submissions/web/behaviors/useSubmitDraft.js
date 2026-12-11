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

  function ownerKey(id, kind) {
    return `draft:${kind}:${readSession()?.user?.id || 'guest'}:${id}`
  }

  function submissionKey(id) {
    return ownerKey(id, 'submission')
  }

  function fileKey(id) {
    return ownerKey(id, 'submission-file')
  }

  function scheduleContent(value, id = assignmentId()) {
    const key = submissionKey(String(id))
    const draft = value === contentBaseline.value ? '' : value
    draftTask.schedule(() => writeDraftText(key, draft))
  }

  function setBaseline(value) {
    contentBaseline.value = value || ''
  }

  function readContent(id, fallback) {
    return readDraftText(submissionKey(String(id))) ?? fallback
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
    const key = submissionKey(String(id))
    draftTask.cancel()
    writeDraftText(key, '')
  }

  function saveDraft(id = assignmentId()) {
    draftTask.cancel()
    if (questions.value.length) content.value = JSON.stringify({ answers: answerValues.value })
    writeDraftText(
      submissionKey(String(id)),
      content.value === contentBaseline.value ? '' : content.value,
    )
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
