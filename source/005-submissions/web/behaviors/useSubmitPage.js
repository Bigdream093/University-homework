import { onMounted, onScopeDispose } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import { checkAnswerView, checkPage } from '../responseChecks.js'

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
    const controller = new AbortController()
    loadController = controller
    pageLoading.value = true
    pageError.value = ''
    try {
      const { data } = await api.get(`/assignments/${id}/student-page`, {
        signal: controller.signal,
      })
      if (sequence !== loadSequence) return
      checkPage(data)
      const hasQuestions = Boolean(data.assignment.required_questions?.length)
      const baseline = hasQuestions
        ? JSON.stringify({ answers: data.submission?.answer_values || {} })
        : data.submission?.content || ''
      let restoredContent = submissionDraft.readContent(id, baseline)
      let restoredAnswers = {}
      if (hasQuestions) {
        const { data: normalized } = await api.post(
          `/assignments/${id}/answer-view`,
          { content: restoredContent },
          { signal: controller.signal },
        )
        if (sequence !== loadSequence) return
        restoredAnswers = checkAnswerView(normalized).answer_values
        restoredContent = JSON.stringify({ answers: restoredAnswers })
      }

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
      submissionDraft.setBaseline(baseline)
      content.value = restoredContent
      answerValues.value = restoredAnswers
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
      if (sequence === loadSequence && !controller.signal.aborted)
        pageError.value = messageOf(error)
    } finally {
      if (sequence === loadSequence) {
        pageLoading.value = false
        loadController = null
      }
    }
  }

  function cancel() {
    loadSequence += 1
    loadController?.abort()
    loadController = null
  }

  onMounted(load)
  onScopeDispose(cancel)

  return { load, cancel }
}
