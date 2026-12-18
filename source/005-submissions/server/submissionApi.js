import { Router } from 'express'
import { allowMultipartBody } from '../../_shared/server/shared/base/requestBody.js'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { studentOnly } from '../../_shared/server/shared/base/roles.js'
import { receiveSubmissionFiles } from '../../_shared/server/shared/files/upload/multipartUpload.js'
import { saveSubmission } from '../../_shared/server/shared/business/submissions/submissionSave.js'
import { assignmentAccess, subjectFor, fail } from '../../_shared/server/shared/business/access.js'
import { getAssignmentDetail } from '../../_shared/server/shared/business/assignmentDetail.js'
import {
  submissionAccess,
  historyRows,
  receipts,
  studentView,
  currentSubmission,
  studentContext,
} from '../../_shared/server/shared/business/submissions/submissionQueries.js'
import { getEffectiveDeadline } from '../../_shared/server/shared/business/assignmentDeadlines.js'
import {
  runTrackedOperation,
  getOperationStatus,
} from '../../_shared/server/shared/files/upload/requestTracking.js'
import { queueCleanup } from '../../_shared/server/shared/files/storage/service.js'
import { stagedFilePaths } from '../../_shared/server/shared/files/storage/stagedFiles.js'
import { serveSubmissionFile } from '../../_shared/server/shared/business/submissions/submissionFiles.js'
import { isLate, nowText } from '../../_shared/server/shared/base/time.js'
import { DEFAULT_ASSIGNMENT_FILE_MAX_MB } from '../../_shared/server/shared/base/limits.js'
import {
  answerInput,
  requiredAnswerValues,
} from '../../_shared/server/shared/business/submissions/requiredAnswers.js'
import {
  checkSubmission,
  getSubmissionSessionOutcome,
} from '../../_shared/server/shared/files/upload/uploadSessions.js'

const router = Router()
export const submissionUploadRoutes = Router()
router.post('/assignments/:id/answer-view', auth, studentOnly, (req, res) => {
  const a = assignmentAccess(req.params.id, req.user)
  const content = answerInput(a.required_answer, req.body.content)
  res.json({ answer_values: requiredAnswerValues(a.required_answer, content) })
})
router.post('/assignments/:id/submission-check', auth, studentOnly, (req, res) => {
  checkSubmission({ ...req.body, assignment_id: req.params.id }, req.user, req.body.files || [])
  res.json({ ok: true })
})
router.get('/assignments/:id/student-page', auth, studentOnly, (req, res) => {
  const assignment = getAssignmentDetail(req.params.id, req.user),
    subject = subjectFor(assignment, req.user),
    row = currentSubmission(assignment, subject, req.user.id),
    context = studentContext(assignment, subject, row ?? null)
  res.json({
    assignment,
    context,
    submission: row
      ? {
          ...studentView({
            ...row,
            kind: subject.group ? 'group' : 'individual',
          }),
          can_submit: subject.can_submit,
          effective_deadline: context.effective_deadline,
        }
      : null,
  })
})
router.get('/assignments/:id/my-submission', auth, studentOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user),
    subject = subjectFor(assignment, req.user)
  const summary = req.query.summary === '1'
  const row = currentSubmission(assignment, subject, req.user.id, summary)
  if (summary) {
    return res.json({ submit_count: row?.submit_count ?? 0, status: row?.status ?? null })
  }
  res.json(
    row
      ? {
          ...studentView({
            ...row,
            kind: subject.group ? 'group' : 'individual',
          }),
          can_submit: subject.can_submit,
          effective_deadline: getEffectiveDeadline(assignment, subject).deadline,
        }
      : null,
  )
})
router.get('/assignments/:id/submission-context', auth, studentOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user),
    subject = subjectFor(assignment, req.user)
  res.json({
    ...studentContext(assignment, subject),
  })
})
// New clients can refresh this additive preflight immediately before the confirmation dialog.
// The actual submission transaction still records its own server-side deadline result.
router.get('/assignments/:id/submission-policy', auth, studentOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user),
    subject = subjectFor(assignment, req.user),
    serverNow = nowText(),
    context = studentContext(assignment, subject),
    deadline = context.effective_deadline
  res.json({
    server_now: serverNow,
    effective_deadline: deadline,
    is_late: Boolean(isLate(deadline, serverNow)),
    can_submit: context.can_submit,
  })
})
submissionUploadRoutes.post(
  '/assignments/:id/submit',
  allowMultipartBody,
  auth,
  studentOnly,
  (req, res, next) => {
    const assignment = assignmentAccess(req.params.id, req.user, {
      write: true,
    })
    if (assignment.status !== 'published') fail(400, '作业已关闭')
    subjectFor(assignment, req.user, { submit: true })
    req.initialSubmissionMode = assignment.submission_mode
    req.uploadLimit = (assignment.max_file_mb ?? DEFAULT_ASSIGNMENT_FILE_MAX_MB) * 1024 * 1024
    req.allowedExtensions = assignment.allowed_extensions
      ? String(assignment.allowed_extensions).split(',')
      : null
    next()
  },
  receiveSubmissionFiles,
  async (req, res) => {
    try {
      const assignment = assignmentAccess(req.params.id, req.user, {
        write: true,
      })
      const result = await runTrackedOperation(req, 'submission', assignment.id, () =>
        studentView(
          saveSubmission({
            assignment,
            studentId: req.user.id,
            sourceFile: req.stagedSource,
            previewFiles: req.stagedPreviews,
            content: req.body.content,
            answerQuestion: req.body.answer_question,
            expectedMode: req.body.submission_mode ?? req.initialSubmissionMode,
            baseVersion: req.body.base_version,
          }),
        ),
      )
      res.status(result.replayed ? 200 : 201).json(result)
    } catch (error) {
      const staged = [req.stagedSource, ...(req.stagedPreviews || [])].filter(Boolean)
      if (staged.length) queueCleanup(stagedFilePaths(staged), '未完成的上传')
      throw error
    }
  },
)
router.get('/assignments/:id/submission-outcome/:sessionId', auth, studentOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user)
  res.set('Cache-Control', 'no-store')
  res.json(getSubmissionSessionOutcome(assignment.id, req.user, req.params.sessionId))
})

router.get('/assignments/:id/upload-status/:key', auth, studentOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user)
  res.json(getOperationStatus(req.user.id, 'submission', assignment.id, req.params.key))
})
for (const [prefix, group] of [
  ['submissions', false],
  ['group-submissions', true],
]) {
  router.get('/' + prefix + '/:id/history', auth, (req, res) => {
    submissionAccess(req.params.id, req.user, group)
    res.json(historyRows(req.params.id, group))
  })
  router.get('/' + prefix + '/:id/receipts', auth, (req, res) => {
    submissionAccess(req.params.id, req.user, group)
    res.json(receipts(req.params.id, group))
  })
  router.get('/' + prefix + '/:id/file', auth, (req, res, next) => {
    if (Array.isArray(req.query.history_id)) fail(400, '历史文件编号只能提供一次')
    serveSubmissionFile({
      submissionId: req.params.id,
      historyId: req.query.history_id,
      group,
      user: req.user,
      res,
      next,
    })
  })
}
export default router
