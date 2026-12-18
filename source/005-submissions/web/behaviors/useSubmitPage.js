import { onMounted, onScopeDispose } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import { useRefresh } from '../../../_shared/web/shared/ui/list/useRefresh.js'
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
  restoreRecovery,
  canSyncGroup,
  hasUnsavedWork,
}) {
  let loadSequence = 0
  let loadController

  const watchingGroup = () =>
    Boolean(
      pageLoaded.value &&
      context.value.group &&
      !pageLoading.value &&
      !pageError.value &&
      canSyncGroup?.(),
    )
  function protectEdits() {
    if (!hasUnsavedWork()) return false
    submissionState.value = {
      kind: 'conflict',
      category: '小组提交已更新',
      message: '本组已有新记录，已保留当前填写内容。请获取最新状态后再决定是否重交。',
    }
    return true
  }
  useRefresh(
    async () => {
      const sequence = loadSequence
      const { data } = await api.get('/assignments/' + assignmentId() + '/my-submission', {
        params: { summary: 1 },
        timeout: 8000,
      })
      if (sequence !== loadSequence || !watchingGroup() || !Number.isInteger(data?.submit_count))
        return
      if (
        data.submit_count === (submission.value?.submit_count ?? 0) &&
        data.status === (submission.value?.status ?? null)
      )
        return
      if (!protectEdits()) await load({ background: true })
    },
    { active: watchingGroup, interval: 15000, minInterval: 3000, immediate: false },
  )

  async function load({ background = false } = {}) {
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
      const hasDraft = restoredContent !== baseline
      let restoredAnswers = hasQuestions ? data.submission?.answer_values || {} : {}
      let needsNormalization = hasQuestions && hasDraft
      if (needsNormalization) {
        try {
          const values = JSON.parse(restoredContent)?.answers
          if (values && typeof values === 'object' && !Array.isArray(values)) {
            const questionIds = new Set(
              data.assignment.required_questions.map((item) => String(item.id)),
            )
            const entries = Object.entries(values)
            if (
              entries.every(([key, value]) => questionIds.has(key) && typeof value === 'string')
            ) {
              restoredAnswers = values
              needsNormalization = false
            }
          }
        } catch {
          // Legacy text is converted by the existing server endpoint.
        }
      }
      if (needsNormalization) {
        const { data: normalized } = await api.post(
          `/assignments/${id}/answer-view`,
          { content: restoredContent },
          { signal: controller.signal },
        )
        if (sequence !== loadSequence) return
        restoredAnswers = checkAnswerView(normalized).answer_values
        restoredContent = JSON.stringify({ answers: restoredAnswers })
      }

      if (background && (!canSyncGroup() || protectEdits())) return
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
      if (hasDraft && restoredContent !== baseline && !hadLoadedPage)
        ElMessage.info('已恢复本机文字草稿')
      syncServerTime(assignment.value.server_now)
      serverLate.value = null
      pageLoaded.value = true
      submissionState.value = { kind: 'idle' }
      requestReference.value = ''
      resetIntent()
      const previousFile = submissionDraft.readPreviousFileName(id)
      if (previousFile && !file.value) {
        submissionDraft.clearFileName(id)
        ElMessage.warning(`上次选择的文件“${previousFile}”如需继续上传，需重新选择；文字已保留。`)
      }
      void restoreRecovery?.()
    } catch (error) {
      if (!background && sequence === loadSequence && !controller.signal.aborted)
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
