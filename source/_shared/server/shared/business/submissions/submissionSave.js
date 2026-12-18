import { randomUUID } from 'node:crypto'
import { db } from '../../../../../_app/server/src/database/db.js'
import { DEFAULT_ASSIGNMENT_FILE_MAX_MB } from '../../base/limits.js'
import { nowText, isLate } from '../../base/time.js'
import { assignmentAccess, subjectFor, fail } from '../access.js'
import { getEffectiveDeadline } from '../assignmentDeadlines.js'
import { queueCleanup } from '../../files/storage/service.js'
import { assignmentGroupMembers, currentSubmission } from './submissionQueries.js'
import { answerInput, requiredAnswerError } from './requiredAnswers.js'
import { submissionTables } from './submissionTables.js'
import {
  allowedUploadName,
  fileExtension,
  individualSubmissionFileName,
  safeName,
  fileSizeAllowed,
  previewCountAllowed,
} from '../../files/fileRules.js'
import { placeholders } from '../../../../../_app/server/src/database/sql.js'
import { resubmissionRule } from './submitPermissions.js'

function submissionGroupName(group) {
  const name = group.name.trim()
  const numbered = /^第\s*(\d+)\s*组(?:\s*[·.]\s*(.+))?$/u.exec(name)
  if (numbered) {
    const prefix = '第' + numbered[1] + '组'
    const label = numbered[2]?.trim()
    return label ? prefix + '.' + label : prefix
  }
  const { number } = db
    .prepare('SELECT COUNT(*) number FROM assignment_groups WHERE assignment_id=? AND id<=?')
    .get(group.assignment_id, group.id)
  const prefix = '第' + number + '组'
  return name ? prefix + '.' + name : prefix
}

export function checkSubmissionMode(assignment, expectedMode, baseVersion) {
  if (
    Number(baseVersion) > 0 &&
    expectedMode != null &&
    expectedMode !== assignment.submission_mode
  )
    fail(409, '教师已修改重交方式。请获取最新状态，核对覆盖或追加方式后重新提交。', {
      publicCode: 'SUBMISSION_VERSION_CONFLICT',
    })
}

export function saveSubmission({
  assignment,
  studentId,
  sourceFile,
  previewFiles = [],
  content,
  answerQuestion = '',
  baseVersion,
  expectedMode,
  afterSave,
}) {
  const result = db.transaction(() => {
    const student = db
      .prepare("SELECT id,username,name,role FROM users WHERE id=? AND role='student'")
      .get(studentId)
    if (!student) fail(404, '学生账号不存在')
    const currentAssignment = assignmentAccess(assignment.id, student, {
      write: true,
    })
    if (currentAssignment.status !== 'published') fail(400, '作业当前不可提交')
    checkSubmissionMode(currentAssignment, expectedMode, baseVersion)
    content = answerInput(currentAssignment.required_answer, content)
    if (String(answerQuestion ?? '') !== (currentAssignment.required_answer || ''))
      fail(409, '作业必答题目已更新，请刷新页面后确认答案')
    const subject = subjectFor(currentAssignment, student, { submit: true }),
      group = !!subject.group
    if (group)
      db.prepare(
        'DELETE FROM absence_grade_marks WHERE assignment_id=? AND assignment_group_id=?',
      ).run(currentAssignment.id, subject.group.id)
    else
      db.prepare('DELETE FROM absence_grade_marks WHERE assignment_id=? AND student_id=?').run(
        currentAssignment.id,
        studentId,
      )
    const storage = submissionTables(group),
      table = storage.ownerTable,
      historyTable = storage.historyTable,
      foreign = storage.historyOwner
    const file = sourceFile,
      previews = previewFiles
    const current = currentSubmission(currentAssignment, subject, studentId)
    // 乐观并发控制：个人与小组（含 append 模式）统一以 submit_count 为版本号，旧页面提交一律 409。
    const version = Number(baseVersion ?? 0)
    if (!Number.isSafeInteger(version) || version < 0) fail(400, '提交版本无效，请刷新页面后重试')
    if (version !== (current?.submit_count || 0))
      fail(
        409,
        group
          ? '本组已有更新，请刷新后确认再提交'
          : '本次作业已有新的提交记录，请刷新页面确认后再提交',
        { publicCode: 'SUBMISSION_VERSION_CONFLICT' },
      )
    const { error: resubmissionError, consumesAttempt: isVoluntaryResubmission } = resubmissionRule(
      current,
      currentAssignment,
    )
    if (resubmissionError) fail(400, resubmissionError)
    const answer = String(content ?? '').trim()
    const answerError = requiredAnswerError(currentAssignment.required_answer, answer)
    if (answerError) fail(400, answerError)
    if (!file) fail(400, '本作业需要上传文件提交')
    if (
      !allowedUploadName(file.originalname, {
        extensions: currentAssignment.allowed_extensions?.split(',') || null,
      })
    )
      fail(400, '源文件格式不符合当前作业要求')
    if (
      !fileSizeAllowed(file.size, currentAssignment.max_file_mb ?? DEFAULT_ASSIGNMENT_FILE_MAX_MB)
    )
      fail(413, '文件超过本作业大小限制')
    // 预览图规则：要求时必交且数量 1..N；未要求时不接受。
    const max = Number(currentAssignment.preview_max_count)
    if (
      !previewCountAllowed(previews.length, {
        required: Boolean(currentAssignment.require_preview_image),
        max,
      })
    ) {
      if (currentAssignment.require_preview_image && !previews.length)
        fail(400, '本作业要求另交图片预览，请至少上传 1 张')
      if (currentAssignment.require_preview_image) fail(400, `预览图最多 ${max} 张`)
      fail(400, '本作业不要求预览图')
    }
    const at = nowText(),
      deadline = getEffectiveDeadline(currentAssignment, subject),
      late = isLate(deadline.deadline, at)
    const extension = fileExtension(file.originalname)
    let name = null
    if (group) {
      const stem = safeName(submissionGroupName(subject.group).replace(/[\\/]/g, '_'))
      name = extension ? stem + '.' + extension : stem
    } else name = individualSubmissionFileName(student, extension)
    // 库内只保存相对存储键；file.path 仅供本次请求内的文件系统操作使用。
    const values = [
      answer || null,
      currentAssignment.required_answer || null,
      file.storageKey,
      name,
      file.size,
      extension,
    ]
    let id = current?.id
    if (current) {
      if (currentAssignment.submission_mode !== 'append') {
        const replaced = db
          .prepare(
            `SELECT file_url FROM ${historyTable} WHERE ${foreign}=? AND file_state='available'`,
          )
          .all(id)
        const oldPreviews = db
          .prepare(
            `SELECT p.id,p.file_url,p.thumbnail_url FROM submission_preview_images p JOIN ${historyTable} h ON p.${group ? 'group_submission_history_id' : 'submission_history_id'}=h.id WHERE h.${foreign}=? AND p.file_state='available'`,
          )
          .all(id)
        queueCleanup(
          [
            ...replaced.map((row) => row.file_url),
            current.file_url,
            ...oldPreviews.flatMap((row) => [row.file_url, row.thumbnail_url].filter(Boolean)),
          ],
          '覆盖提交的旧文件',
        )
        db.prepare(
          `UPDATE ${historyTable} SET file_state='replaced',replaced_at=? WHERE ${foreign}=? AND file_state='available'`,
        ).run(at, id)
        if (oldPreviews.length)
          db.prepare(
            `UPDATE submission_preview_images SET file_state='replaced',replaced_at=? WHERE id IN (${placeholders(oldPreviews)})`,
          ).run(at, ...oldPreviews.map((row) => row.id))
      }
      db.prepare(
        `UPDATE ${table} SET excellent=0,content=?,answer_question=?,file_url=?,file_name=?,file_size=?,file_type=?,submit_count=submit_count+1,resubmit_count=resubmit_count+?,status='submitted',score=NULL,comment=NULL,returned_reason=NULL,is_late=?,submitted_at=?,graded_at=NULL${group ? ',submitted_by=?' : ''} WHERE id=?`,
      ).run(...values, isVoluntaryResubmission ? 1 : 0, late, at, ...(group ? [studentId] : []), id)
    } else {
      const sql = group
        ? "INSERT INTO group_submissions(assignment_group_id,content,answer_question,file_url,file_name,file_size,file_type,submit_count,status,is_late,submitted_at,submitted_by) VALUES(?,?,?,?,?,?,?,1,'submitted',?,?,?)"
        : "INSERT INTO submissions(assignment_id,student_id,content,answer_question,file_url,file_name,file_size,file_type,submit_count,status,is_late,submitted_at) VALUES(?,?,?,?,?,?,?,?,1,'submitted',?,?)"
      id = db
        .prepare(sql)
        .run(
          ...(group ? [subject.group.id] : [currentAssignment.id, studentId]),
          ...values,
          late,
          at,
          ...(group ? [studentId] : []),
        ).lastInsertRowid
    }
    const history = db
      .prepare(
        `INSERT INTO ${historyTable}(${foreign},content,answer_question,file_url,file_name,file_size,file_type,file_state,is_late,submitted_at${group ? ',submitted_by' : ''}) VALUES(?,?,?,?,?,?,?,?,?,?${group ? ',?' : ''})`,
      )
      .run(id, ...values, 'available', late, at, ...(group ? [studentId] : []))
    const historyId = history.lastInsertRowid
    previews.forEach((preview, index) => {
      db.prepare(
        `INSERT INTO submission_preview_images(${group ? 'group_submission_history_id' : 'submission_history_id'},file_url,thumbnail_url,original_name,file_size,mime_type,width,height,sha256,sort_order,file_state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,'available',?)`,
      ).run(
        historyId,
        preview.storageKey,
        preview.thumbnailKey || null,
        safeName(preview.originalname),
        preview.size,
        preview.image?.mime || preview.mimetype || 'image/png',
        preview.image?.width ?? null,
        preview.image?.height ?? null,
        preview.sha256,
        index,
        at,
      )
    })
    const members = group ? assignmentGroupMembers(subject.group.id, { ordered: true }) : null
    const previewSnapshot = previews.map((preview, index) => ({
      name: safeName(preview.originalname),
      size: preview.size,
      sha256: preview.sha256,
      order: index,
    }))
    const snapshot = {
      course_id: currentAssignment.course_id,
      course_name: currentAssignment.course_name,
      assignment_title: currentAssignment.title,
      answer_question: currentAssignment.required_answer || null,
      answer,
      work_mode: currentAssignment.work_mode,
      student: { username: student.username, name: student.name },
      group: group ? { id: subject.group.id, name: subject.group.name, members } : null,
      file_name: name,
      file_size: file.size,
      file_type: extension,
      file_state: 'available',
      preview_count: previewSnapshot.length,
      previews: previewSnapshot,
      submitted_at: at,
      is_late: !!late,
      effective_deadline: deadline.deadline,
      extension: deadline.extension
        ? {
            id: deadline.extension.id,
            approved_deadline: deadline.extension.approved_deadline,
          }
        : null,
      submit_count: (current?.submit_count || 0) + 1,
      resubmit_count: (current?.resubmit_count || 0) + (isVoluntaryResubmission ? 1 : 0),
    }
    const receiptNo = 'MH-' + randomUUID()
    db.prepare(
      `INSERT INTO submission_receipts(receipt_no,${group ? 'group_submission_history_id' : 'submission_history_id'},assignment_id,${group ? 'assignment_group_id' : 'student_id'},snapshot_json,created_at) VALUES(?,?,?,?,?,?)`,
    ).run(
      receiptNo,
      historyId,
      currentAssignment.id,
      group ? subject.group.id : studentId,
      JSON.stringify(snapshot),
      at,
    )
    const submissionResult = {
      ...db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id),
      preview_count: previewSnapshot.length,
      receipt_no: receiptNo,
      kind: group ? 'group' : 'individual',
    }
    afterSave?.(submissionResult)
    return submissionResult
  })()
  return result
}
