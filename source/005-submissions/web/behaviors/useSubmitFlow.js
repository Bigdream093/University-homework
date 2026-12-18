import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import {
  intentSignature,
  isSubmissionConflict,
  newRequestId,
} from '../../../_shared/web/shared/files/upload/useUpload.js'
import { checkPage } from '../responseChecks.js'
import { confirmCopy } from '../submitRules.js'
import { createSubmissionRecovery } from './submissionRecovery.js'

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
  let resumableId = null
  const recovery = createSubmissionRecovery()

  function resetIntent() {
    confirmedIntent = null
    resumableId = null
  }

  function persistRecovery() {
    return recovery.persist(String(assignmentId()))
  }

  function restoreRecovery() {
    const id = String(assignmentId())
    const entry = recovery.read(id)
    if (!entry) return
    requestReference.value = entry.reference
    submissionState.value = {
      kind: 'uncertain',
      category: '结果待确认',
      message: '正在核对上一次提交。',
      reference: entry.reference,
    }
    return querySubmission()
  }

  function intentKey({ assignmentId, baseVersion, metadata, sourceFile, previewFiles }) {
    const identify = (selected) =>
      selected
        ? {
            name: selected.name,
            size: selected.size,
            modified: selected.lastModified,
          }
        : null
    return intentSignature({
      assignmentId,
      baseVersion,
      content: metadata.content,
      requiredAnswer: metadata.answer_question,
      submissionMode: metadata.submission_mode,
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

  async function acceptReceipt(result, targetAssignmentId, sessionId) {
    recovery.clear(targetAssignmentId, sessionId)
    submissionState.value = { kind: 'idle' }
    resetIntent()
    requestReference.value = ''
    submissionDraft.clearContent(targetAssignmentId)
    submissionDraft.clearFileName(targetAssignmentId)
    await onSuccess(result, targetAssignmentId)
  }

  async function querySubmission(review = false) {
    if (submissionLocked.value || submissionState.value.kind !== 'uncertain') return
    const targetAssignmentId = String(assignmentId())
    const reference = requestReference.value
    if (!reference || !upload.queryResult) return
    submissionLocked.value = true
    try {
      const entry = recovery.read(targetAssignmentId)
      const status = await upload.queryResult({
        assignmentId: targetAssignmentId,
        reference,
        ...(entry ? { sessionId: entry.sessionId } : {}),
      })
      if (String(assignmentId()) !== targetAssignmentId) return
      if (status.state === 'succeeded' && status.result?.id) {
        await acceptReceipt(status.result, targetAssignmentId, entry?.sessionId)
      } else if (['failed', 'cancelled', 'uploading'].includes(status.state)) {
        upload.resetDisplay?.()
        if (status.state === 'uploading' && entry) {
          resumableId = targetAssignmentId
          editingSubmission.value = true
        } else if (status.state !== 'uploading') {
          recovery.clear(targetAssignmentId, entry?.sessionId)
          resetIntent()
        }
        submissionState.value = { kind: 'idle' }
        ElMessage.info(
          status.state === 'uploading'
            ? '服务器尚未保存。请使用原文件、预览图和答案继续原上传。'
            : '服务器确认未保存，可以重试。',
        )
      } else if (status.state === 'unknown' && review && entry && submissionState.value.canReview) {
        const { data } = await api.get('/assignments/' + targetAssignmentId + '/student-page')
        const { assignment: current, submission: latest } = checkPage(data)
        if (
          String(current.id) !== targetAssignmentId ||
          String(assignmentId()) !== targetAssignmentId
        )
          return
        const summary = latest
          ? '服务器最近一次提交：' +
            latest.submitted_at +
            '，' +
            (latest.display_file_name || latest.file_name || '在线答案') +
            '。'
          : '服务器目前没有提交记录。'
        try {
          await ElMessageBox.confirm(
            summary + '请核对提交历史。结束查询只清除本机这次待确认标记，不会撤销或重新提交作业。',
            '核对提交记录',
            {
              confirmButtonText: '已核对，结束查询',
              cancelButtonText: '保留查询',
              type: 'warning',
            },
          )
        } catch {
          return
        }
        if (
          String(assignmentId()) !== targetAssignmentId ||
          recovery.read(targetAssignmentId)?.sessionId !== entry.sessionId
        )
          return
        recovery.clear(targetAssignmentId, entry.sessionId)
        if (recovery.read(targetAssignmentId)) {
          ElMessage.warning('未能清除本机查询记录，请稍后重试。')
          return
        }
        upload.resetDisplay?.()
        resetIntent()
        submissionState.value = { kind: 'idle' }
        requestReference.value = ''
        await load()
      } else {
        submissionState.value = {
          ...submissionState.value,
          canReview: status.state === 'unknown' && Boolean(entry),
          message:
            status.state === 'processing'
              ? '服务器仍在处理，请稍后再查询。'
              : '暂时没有找到这次提交的原回执。你可以查看提交历史，或稍后再查询；不会自动重交。',
        }
      }
    } catch {
      submissionState.value = {
        ...submissionState.value,
        canReview: false,
        message: '暂时无法查询服务器结果，请稍后再试。',
      }
    } finally {
      submissionLocked.value = false
    }
  }

  function markCancellationPending(entry) {
    resumableId = null
    requestReference.value = entry.reference
    submissionState.value = {
      kind: 'uncertain',
      category: '结果待确认',
      message: '请查询原会话，确认取消是否已生效。',
      reference: entry.reference,
    }
  }

  async function cancelUpload() {
    const id = String(assignmentId())
    const pausedEntry = !upload.busy.value && resumableId === id && recovery.read(id)
    await upload.cancel()
    if (pausedEntry && String(assignmentId()) === id) markCancellationPending(pausedEntry)
  }

  async function submit(restart = false) {
    if (submissionState.value.kind === 'uncertain') return querySubmission()
    const currentSubmission = submission.value
    if (currentSubmission && !editingSubmission.value) return
    if (submissionLocked.value || submissionState.value.kind === 'conflict') return
    const targetAssignmentId = String(assignmentId())
    const entry = recovery.read(targetAssignmentId)
    if (entry && resumableId !== targetAssignmentId) return restoreRecovery()
    saveDraft(targetAssignmentId)
    const sourceFile = file.value
    const answer = assignment.value.required_answer ? content.value : ''
    if (!sourceFile) {
      ElMessage.warning('请选择作业源文件')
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
      const { required_answer, submission_mode } = assignment.value
      const metadata = {
        submission_mode,
        content: answer,
        answer_question: required_answer || '',
      }
      const files = [
        { role: 'source', file: sourceFile, order: 0 },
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
      reference = entry?.reference || (sameIntent ? confirmedIntent.reference : newRequestId())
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
        const appendMode = Boolean(currentSubmission) && submission_mode === 'append'
        const confirmed = await confirmSubmit({
          isLate,
          appendMode,
          replacesFile: !appendMode && Boolean(sourceFile && currentSubmission?.file_name),
        })
        if (!confirmed) return
      }
      if (String(assignmentId()) !== targetAssignmentId) return
      confirmedIntent = { signature, isLate, reference }
      await api.post('/assignments/' + targetAssignmentId + '/submission-check', {
        metadata,
        base_version: baseVersion,
        files: files.map(({ role, file }) => ({
          role,
          name: file.name,
          size: file.size,
        })),
      })
      if (String(assignmentId()) !== targetAssignmentId) return
      confirming.value = false
      loading.value = true
      submissionState.value = { kind: 'idle' }
      const result = await upload.start({
        restart: restart === true,
        kind: 'submission',
        target: { assignment_id: Number(targetAssignmentId) },
        metadata,
        baseVersion,
        clientReference: reference,
        ...(entry ? { resumeSession: entry } : {}),
        onSaving: (pending) => recovery.save(targetAssignmentId, pending),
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
      await acceptReceipt(result, targetAssignmentId)
    } catch (error) {
      if (error.code === 'UPLOAD_RESUME_ORIGINAL') {
        ElMessage.warning(messageOf(error))
      } else if (
        ['UPLOAD_PAUSED', 'UPLOAD_CANCELLED', 'UPLOAD_RECOVERY_PAUSED'].includes(error.code)
      ) {
        if (error.code === 'UPLOAD_CANCELLED' && entry) {
          return markCancellationPending(entry)
        }
        submissionState.value = { kind: 'idle' }
      } else if (isSubmissionConflict(error) && !recovery.read(targetAssignmentId)) {
        submissionState.value = {
          kind: 'conflict',
          category: failureCategory(error, false),
          message: messageOf(error),
          reference: requestReference.value || reference,
        }
      } else {
        const pending = recovery.read(targetAssignmentId)
        const uncertain = uploadPhase.value === 'uncertain' || Boolean(pending)
        if (uncertain) resumableId = null
        const requestId =
          pending?.reference || requestReference.value || reference || newRequestId()
        requestReference.value = requestId
        submissionState.value = {
          kind: uncertain ? 'uncertain' : 'failed',
          category: failureCategory(error, uncertain),
          message: uncertain
            ? '原上传的结果待确认。请查询原回执，不要重复提交。'
            : messageOf(error),
          reference: requestId,
        }
      }
    } finally {
      loading.value = false
      confirming.value = false
      submissionLocked.value = false
    }
  }

  return {
    submit,
    cancelUpload,
    resetIntent,
    restoreRecovery,
    persistRecovery,
    reviewRecovery: () => querySubmission(true),
  }
}
