import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import {
  intentSignature,
  isSubmissionConflict,
  newRequestId,
} from '../../../_shared/web/shared/files/upload/useUpload.js'
import { confirmCopy } from '../submitRules.js'

export function useSubmitFlow({
  assignmentId,
  assignment,
  submission,
  content,
  editingSubmission,
  submissionLocked,
  confirming,
  loading,
  submissionState,
  requestReference,
  file,
  previews,
  checklist,
  upload,
  uploadPhase,
  uploadState,
  deadline,
  serverLate,
  saveDraft,
  refreshPolicy,
  failureCategory,
  submissionDraft,
  load,
  onSuccess,
}) {
  let confirmedIntent = null

  function resetIntent() {
    confirmedIntent = null
  }

  function intentKey({ assignmentId, baseVersion, metadata, sourceFile, previewFiles }) {
    const identify = (selected) =>
      selected
        ? { name: selected.name, size: selected.size, modified: selected.lastModified }
        : null
    return intentSignature({
      assignmentId,
      baseVersion,
      content: metadata.content,
      requiredAnswer: metadata.answer_question,
      file: identify(sourceFile),
      previews: previewFiles.map(identify),
    })
  }

  async function confirmSubmit(options) {
    const confirmation = confirmCopy(options)
    if (!confirmation) return true

    try {
      await ElMessageBox.confirm(confirmation.message, confirmation.title, {
        type: 'warning',
        confirmButtonText: confirmation.confirmButtonText,
        cancelButtonText: confirmation.cancelButtonText,
      })
      return true
    } catch {
      return false
    }
  }

  async function submit() {
    const currentSubmission = submission.value
    if (currentSubmission && !editingSubmission.value) return
    if (submissionLocked.value || submissionState.value.kind === 'conflict') return
    const targetAssignmentId = String(assignmentId())
    saveDraft(targetAssignmentId)
    const sourceFile = file.value
    const answer = content.value
    if (!sourceFile && !answer.trim()) {
      ElMessage.warning('请选择文件或填写在线作答内容')
      return
    }
    const failing = checklist.value.find((item) => !item.ok)
    if (failing) {
      ElMessage.warning(failing.text)
      return
    }
    submissionLocked.value = true
    confirming.value = true
    const previousState = submissionState.value.kind
    let reference = ''
    try {
      const previewFiles = [...previews.value]
      const baseVersion = currentSubmission?.submit_count || 0
      const { required_answer, submission_mode, type } = assignment.value
      const metadata = { content: answer, answer_question: required_answer || '' }
      const files = [
        ...(sourceFile ? [{ role: 'source', file: sourceFile, order: 0 }] : []),
        ...previewFiles.map((preview, index) => ({
          role: 'preview',
          file: preview,
          order: index + 1,
        })),
      ]
      const signature = intentKey({
        assignmentId: targetAssignmentId,
        baseVersion,
        metadata,
        sourceFile,
        previewFiles,
      })
      const sameIntent = confirmedIntent?.signature === signature
      reference = sameIntent ? confirmedIntent.reference : newRequestId()
      requestReference.value = reference
      if (!(await refreshPolicy(targetAssignmentId, reference))) {
        submissionState.value = { kind: 'idle' }
        await load()
        ElMessage.warning('作业状态已变化，页面已刷新，请确认当前提交权限。')
        return
      }
      if (String(assignmentId()) !== targetAssignmentId) return
      const isLate = serverLate.value ?? deadline.value.kind === 'late'
      const skipConfirmation =
        sameIntent &&
        (previousState === 'uncertain' ||
          Boolean(confirmedIntent && confirmedIntent.isLate === isLate))
      if (!skipConfirmation) {
        const appendMode = submission_mode === 'append'
        const confirmed = await confirmSubmit({
          isLate,
          appendMode,
          replacesFile: !appendMode && Boolean(sourceFile && currentSubmission?.file_name),
          replacesAnswer:
            !appendMode && type === 'online' && Boolean(currentSubmission && answer.trim()),
        })
        if (!confirmed) return
      }
      if (String(assignmentId()) !== targetAssignmentId) return
      confirmedIntent = { signature, isLate, reference }
      await api.post('/assignments/' + targetAssignmentId + '/submission-check', {
        metadata,
        base_version: baseVersion,
        files: files.map(({ role, file }) => ({ role, name: file.name, size: file.size })),
      })
      if (String(assignmentId()) !== targetAssignmentId) return
      confirming.value = false
      loading.value = true
      submissionState.value = { kind: 'idle' }
      const result = await upload.start({
        kind: 'submission',
        target: { assignment_id: Number(targetAssignmentId) },
        metadata,
        baseVersion,
        clientReference: reference,
        onRequestId: (value) => {
          requestReference.value = value
        },
        files,
        fallback: {
          url: `/assignments/${targetAssignmentId}/submit`,
          statusUrl: `/assignments/${targetAssignmentId}/upload-status/`,
          fields: { ...metadata, base_version: baseVersion },
          file: sourceFile,
          extraFiles: previewFiles,
        },
      })
      submissionState.value = { kind: 'idle' }
      resetIntent()
      requestReference.value = ''
      submissionDraft.clearContent(targetAssignmentId)
      submissionDraft.clearFileName(targetAssignmentId)
      await onSuccess(result, targetAssignmentId)
    } catch (error) {
      if (['UPLOAD_PAUSED', 'UPLOAD_CANCELLED'].includes(error.code)) {
        submissionState.value = { kind: 'idle' }
      } else if (isSubmissionConflict(error)) {
        submissionState.value = {
          kind: 'conflict',
          category: failureCategory(error, false),
          message: messageOf(error),
          reference: requestReference.value || reference,
        }
      } else {
        const uncertain = uploadPhase.value === 'uncertain'
        const requestId = requestReference.value || reference || newRequestId()
        requestReference.value = requestId
        submissionState.value = {
          kind: uncertain ? 'uncertain' : 'failed',
          category: failureCategory(error, uncertain),
          message: uncertain ? uploadState.value : messageOf(error),
          reference: requestId,
        }
      }
    } finally {
      loading.value = false
      confirming.value = false
      submissionLocked.value = false
    }
  }

  return { submit, resetIntent }
}
