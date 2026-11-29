import { onMounted, onScopeDispose } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../../shared/base/api/apiRequest.js'
import { checkPage } from '../responseChecks.js'

export function useSubmitPage({
  assignmentId,
  assignment,
  context,
  submission,
  content,
  answerValues,
  editingSubmission,
  pageLoading,
  pageLoaded,
  pageError,
  submissionState,
  requestReference,
  serverLate,
  file,
  submissionDraft,
  syncServerTime,
  resetIntent,
}) {
  let loadSequence = 0
  let loadController

  async function load() {
    const sequence = ++loadSequence
    const id = String(assignmentId())
    loadController?.abort()
    loadController = new AbortController()
    pageLoading.value = true
    pageError.value = ''
    try {
      const { data } = await api.get(`/assignments/${id}/student-page`, {
        signal: loadController.signal,
      })
      if (sequence !== loadSequence) return
      checkPage(data)
      const previousSubmission = submission.value
      const hadLoadedPage = pageLoaded.value
      assignment.value = data.assignment
      context.value = data.context
      submission.value = data.submission
      if (!submission.value) editingSubmission.value = true
      else if (
        !hadLoadedPage ||
        !previousSubmission ||
        previousSubmission.status !== submission.value.status ||
        previousSubmission.submit_count !== submission.value.submit_count
      )
        editingSubmission.value = false
      submissionDraft.setBaseline(
        assignment.value.required_questions?.length
          ? JSON.stringify({ answers: submission.value?.answer_values || {} })
          : submission.value?.content || '',
      )
      content.value = submissionDraft.readContent(id, submissionDraft.contentBaseline.value)
      if (assignment.value.required_questions?.length) {
        const { data: normalized } = await api.post('/assignments/' + id + '/answer-view', {
          content: content.value,
        })
        if (sequence !== loadSequence) return
        answerValues.value = normalized.answer_values
        content.value = JSON.stringify({ answers: answerValues.value })
      } else answerValues.value = {}
      syncServerTime(assignment.value.server_now)
      serverLate.value = null
      pageLoaded.value = true
      submissionState.value = { kind: 'idle' }
      requestReference.value = ''
      resetIntent()
      const previousFile = submissionDraft.readPreviousFileName(id)
      if (previousFile && !file.value) {
        submissionDraft.clearFileName(id)
        ElMessage.warning(`上次未提交的文件“${previousFile}”需要重新选择，在线文字已为你保留。`)
      }
    } catch (error) {
      if (sequence === loadSequence && error.name !== 'CanceledError')
        pageError.value = messageOf(error)
    } finally {
      if (sequence === loadSequence) pageLoading.value = false
    }
  }

  function cancel() {
    loadSequence += 1
    loadController?.abort()
  }

  onMounted(load)
  onScopeDispose(cancel)

  return { load, cancel }
}
