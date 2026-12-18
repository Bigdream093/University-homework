import { scoreLockedSql } from './assignmentList.js'
import { checkDraftRoster, writeRoster, validatePublishSnapshot } from './groupSnapshots.js'
import { validateEditorImages } from '../../_shared/server/shared/files/editor/access.js'
import { contentFormat } from '../../_shared/server/shared/base/content.js'
import {
  ASSIGNMENT_FILE_SIZE_OPTIONS_MB,
  DEFAULT_ASSIGNMENT_FILE_MAX_MB,
  LIMITS,
} from '../../_shared/server/shared/base/limits.js'
import { db } from '../../_app/server/src/database/db.js'
import {
  contentValue,
  courseAccess,
  assignmentAccess,
  textValue,
  fail,
  requireRole,
} from '../../_shared/server/shared/business/access.js'
import { nowText, validTime } from '../../_shared/server/shared/base/time.js'
import { parseAllowedExtensions } from '../../_shared/server/shared/files/fileRules.js'
import { moveContent, nextOrder } from '../../_shared/server/shared/business/contentOrder.js'
import { deleteAssignment } from '../../_shared/server/shared/business/assignmentDeletion.js'
import {
  serializeRequiredQuestions,
  questionDefinitionError,
} from '../../_shared/server/shared/business/submissions/requiredAnswers.js'
import { validPreviewCountLimit } from '../../_shared/server/shared/files/fileRules.js'

const FILE_SIZE_OPTION_LABELS = ASSIGNMENT_FILE_SIZE_OPTIONS_MB.map((size) =>
  size === 1024 ? '1 GB' : `${size} MB`,
)
const FILE_SIZE_OPTIONS_LABEL = `${FILE_SIZE_OPTION_LABELS.slice(0, -1).join('、')} 或 ${FILE_SIZE_OPTION_LABELS.at(-1)}`
function assignmentFields(body, current = {}) {
  const input = { ...current, ...body }
  if ('counts_toward_grade' in body && typeof body.counts_toward_grade !== 'boolean')
    fail(400, '参与评分设置无效')
  const countsTowardGrade = Number(body.counts_toward_grade ?? current.counts_toward_grade ?? 1)
  if ('required_questions' in body) {
    const serialized = JSON.stringify({
      kind: 'required-questions',
      version: 1,
      questions: body.required_questions,
    })
    const error = questionDefinitionError(serialized)
    if (error && (!Array.isArray(body.required_questions) || body.required_questions.length))
      fail(400, error)
    input.required_answer = serializeRequiredQuestions(body.required_questions)
  }
  const title = textValue(input.title, '作业标题', LIMITS.assignmentTitle),
    deadline = input.deadline || null
  const maxFileMb = Number(input.max_file_mb ?? DEFAULT_ASSIGNMENT_FILE_MAX_MB),
    totalScore = Number((countsTowardGrade ? input.total_score : current.total_score) ?? 100),
    allowResubmit = Number(input.allow_resubmit_count ?? 1)
  if (deadline && !validTime(deadline)) fail(400, '截止时间格式无效')
  if (!ASSIGNMENT_FILE_SIZE_OPTIONS_MB.includes(maxFileMb) && maxFileMb !== current.max_file_mb)
    fail(400, `文件大小上限只能是 ${FILE_SIZE_OPTIONS_LABEL}`)
  if (
    !Number.isFinite(totalScore) ||
    totalScore <= 0 ||
    !Number.isInteger(allowResubmit) ||
    allowResubmit < -1
  )
    fail(400, '分值或提交次数无效')
  const workMode = input.work_mode ?? 'individual',
    groupPolicy = input.group_submit_policy ?? 'designated'
  const submissionMode = input.submission_mode ?? 'overwrite',
    type = 'document'
  if (
    !['individual', 'group'].includes(workMode) ||
    !['designated', 'any'].includes(groupPolicy) ||
    !['overwrite', 'append'].includes(submissionMode) ||
    (body.type !== undefined && body.type !== 'document')
  )
    fail(400, '作业设置无效')
  // 已发布或已有提交的作业冻结个人/分组类型；groups_locked 在发布时置位。
  const hasSubmissions =
    current.id &&
    (current.status !== 'draft' ||
      current.groups_locked ||
      db.prepare('SELECT 1 FROM submissions WHERE assignment_id=?').get(current.id) ||
      db
        .prepare(
          'SELECT 1 FROM group_submissions s JOIN assignment_groups g ON g.id=s.assignment_group_id WHERE g.assignment_id=?',
        )
        .get(current.id))
  if (hasSubmissions && workMode !== current.work_mode)
    fail(400, '已发布或已有提交的作业不能改变个人/分组类型')
  const allowedExtensions = parseAllowedExtensions(input.allowed_extensions)
  // 预览图要求只约束之后的提交；既有提交按各自历史记录继续展示。
  const requirePreview = Number(Boolean(input.require_preview_image))
  const previewMax = Number(input.preview_max_count ?? 3)
  if (!validPreviewCountLimit(previewMax)) fail(400, '预览图上限必须是1到10张')
  const format = contentFormat(input.description_format)
  const requiredAnswer =
    textValue(input.required_answer, '必答题目', LIMITS.requiredAnswer, false) || null
  const questionError = questionDefinitionError(requiredAnswer)
  if (questionError) fail(400, questionError)
  return [
    title,
    contentValue(input.description, format, '作业要求', LIMITS.richText, false),
    type,
    deadline,
    totalScore,
    allowResubmit,
    submissionMode,
    maxFileMb,
    workMode,
    groupPolicy,
    allowedExtensions ? allowedExtensions.join(',') : null,
    requirePreview,
    previewMax,
    format,
    requiredAnswer,
    textValue(input.assignment_summary, '作业摘要', LIMITS.assignmentSummary),
    countsTowardGrade,
  ]
}
function publishValidatedAssignment(assignment) {
  if (assignment.work_mode === 'group') {
    const groups = db
      .prepare('SELECT * FROM assignment_groups WHERE assignment_id=?')
      .all(assignment.id)
    if (!groups.length) fail(400, '请先核对本次作业名单')
    for (const group of groups) {
      const members = db
        .prepare('SELECT student_id FROM assignment_group_members WHERE assignment_group_id=?')
        .all(group.id)
      if (!members.length) fail(400, '不能发布空小组')
      if (!assignment.groups_locked)
        for (const member of members) {
          const enrolled = db
            .prepare(
              "SELECT 1 FROM course_students c JOIN users u ON u.id=c.student_id WHERE c.course_id=? AND c.student_id=? AND u.status='active'",
            )
            .get(assignment.course_id, member.student_id)
          if (!enrolled) fail(400, '名单成员已退课，请重新核对')
        }
      if (
        !assignment.groups_locked &&
        assignment.group_submit_policy === 'designated' &&
        !members.some((member) => member.student_id === group.submitter_id)
      )
        fail(400, '小组没有有效提交人')
    }
    if (!assignment.groups_locked) validatePublishSnapshot(assignment)
  }
  if (assignment.work_mode === 'group' && !assignment.groups_locked) {
    db.prepare('UPDATE assignments SET groups_locked_at=?,groups_unassigned_json=? WHERE id=?').run(
      nowText(),
      '[]',
      assignment.id,
    )
  }
  db.prepare(
    "UPDATE assignments SET status='published',groups_locked=1,updated_at=? WHERE id=?",
  ).run(nowText(), assignment.id)
}
export function createAssignment(courseId, user, body) {
  requireRole(user, 'teacher')
  return db.transaction(() => {
    const course = courseAccess(courseId, user, {
        write: true,
        groups: body.work_mode === 'group',
      }),
      source =
        body.copy_from_id === undefined
          ? null
          : assignmentAccess(body.copy_from_id, user, { write: true }),
      fields = assignmentFields(body, source ? { max_file_mb: source.max_file_mb } : {}),
      status = body.status ?? 'draft'
    if (source && (source.course_id !== course.id || status !== 'draft'))
      fail(400, '只能在本课程复制为草稿')
    if (!['draft', 'published'].includes(status)) fail(400, '新作业状态无效')
    validateEditorImages(fields[1], fields[13], user)
    const inserted = db
      .prepare(
        "INSERT INTO assignments(course_id,title,description,type,deadline,total_score,allow_resubmit_count,submission_mode,max_file_mb,work_mode,group_submit_policy,allowed_extensions,require_preview_image,preview_max_count,description_format,required_answer,assignment_summary,counts_toward_grade,grade_weight,status,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,'draft',?,?,?)",
      )
      .run(
        course.id,
        ...fields,
        nextOrder('assignments', 'course_id', course.id),
        nowText(),
        nowText(),
      ).lastInsertRowid
    const created = db.prepare('SELECT * FROM assignments WHERE id=?').get(inserted)
    writeRoster(created, user, body)
    if (status === 'published') publishValidatedAssignment(created)
    return db.prepare('SELECT * FROM assignments WHERE id=?').get(inserted)
  })()
}

export function updateAssignment(assignmentId, user, body) {
  requireRole(user, 'teacher')
  return db.transaction(() => {
    const assignment = assignmentAccess(assignmentId, user, { write: true }),
      fields = assignmentFields(body, assignment)
    checkDraftRoster(assignment, body.draft_group_ids)
    if (
      fields[4] !== assignment.total_score &&
      db.prepare(`SELECT 1 FROM assignments WHERE id=? AND ${scoreLockedSql}`).get(assignment.id)
    )
      fail(409, '已有评分记录，不能修改满分。请刷新后核对作业设置。')
    if (body.work_mode === 'group' && assignment.work_mode !== 'group')
      courseAccess(assignment.course_id, user, { groups: true })
    if (assignment.work_mode === 'group' && body.work_mode === 'individual')
      db.prepare('DELETE FROM assignment_groups WHERE assignment_id=?').run(assignment.id)
    const countsTowardGrade = fields.at(-1)
    if (!countsTowardGrade && assignment.is_final)
      fail(409, '请先在成绩汇总中指定其他期末作业，再取消参与评分')
    validateEditorImages(fields[1], fields[13], user)
    const at = nowText()
    db.prepare(
      'UPDATE assignments SET title=?,description=?,type=?,deadline=?,total_score=?,allow_resubmit_count=?,submission_mode=?,max_file_mb=?,work_mode=?,group_submit_policy=?,allowed_extensions=?,require_preview_image=?,preview_max_count=?,description_format=?,required_answer=?,assignment_summary=?,counts_toward_grade=?,updated_at=? WHERE id=?',
    ).run(...fields, at, assignment.id)
    if (countsTowardGrade && !assignment.counts_toward_grade) {
      // Reopen reviewed work that now needs a score.
      if (assignment.work_mode === 'group')
        db.prepare(
          "UPDATE group_submissions SET status='submitted',graded_at=NULL WHERE status='graded' AND score IS NULL AND assignment_group_id IN (SELECT id FROM assignment_groups WHERE assignment_id=?)",
        ).run(assignment.id)
      else
        db.prepare(
          "UPDATE submissions SET status='submitted',graded_at=NULL WHERE status='graded' AND score IS NULL AND assignment_id=?",
        ).run(assignment.id)
    }
    const updated = db.prepare('SELECT * FROM assignments WHERE id=?').get(assignment.id)
    writeRoster(updated, user, body)
    if (body.publish === true) {
      if (assignment.status !== 'draft') fail(409, '仅草稿可以直接发布')
      publishValidatedAssignment(updated)
    }
    const cancelled =
      assignment.deadline && !fields[3]
        ? db
            .prepare(
              "UPDATE extension_requests SET status='cancelled',decision_reason='作业截止时间已清空',decided_at=? WHERE assignment_id=? AND status='pending'",
            )
            .run(at, assignment.id).changes
        : 0
    return {
      ...db.prepare('SELECT * FROM assignments WHERE id=?').get(assignment.id),
      cancelled_extension_count: cancelled,
    }
  })()
}

export function publishAssignment(assignmentId, user) {
  requireRole(user, 'teacher')
  return db.transaction(() => {
    const assignment = assignmentAccess(assignmentId, user, { write: true })
    if (assignment.work_mode === 'group') courseAccess(assignment.course_id, user, { groups: true })
    publishValidatedAssignment(assignment)
    return { message: '作业已发布' }
  })()
}

export function closeAssignment(assignmentId, user) {
  requireRole(user, 'teacher')
  return db.transaction(() => {
    const assignment = assignmentAccess(assignmentId, user, { write: true })
    if (assignment.status === 'draft') fail(400, '草稿不能直接关闭')
    db.prepare("UPDATE assignments SET status='closed',updated_at=? WHERE id=?").run(
      nowText(),
      assignment.id,
    )
    return { message: '作业已关闭；待审批的延期申请保留，可拒绝但不可批准' }
  })()
}

export function removeAssignment(assignmentId, user) {
  requireRole(user, 'teacher')
  db.transaction(() => {
    const assignment = assignmentAccess(assignmentId, user, { write: true })
    if (assignment.is_final) fail(409, '请先在成绩汇总中指定其他期末作业，再删除该作业')
    // 删除服务已有事务，将删除记录和文件清理队列一起提交。
    deleteAssignment(assignment.id, user)
  })()
  return { message: '作业已删除' }
}

export function moveAssignment(assignmentId, user, direction) {
  requireRole(user, 'teacher')
  const assignment = assignmentAccess(assignmentId, user, { write: true })
  return {
    moved: moveContent({
      table: 'assignments',
      id: assignment.id,
      scopeColumn: 'course_id',
      scopeId: assignment.course_id,
      direction,
    }),
  }
}
