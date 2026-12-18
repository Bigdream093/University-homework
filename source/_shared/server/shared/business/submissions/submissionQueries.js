import { submissionView } from '../responseViews.js'
import { db } from '../../../../../_app/server/src/database/db.js'
import { placeholders } from '../../../../../_app/server/src/database/sql.js'
import { assignmentAccess, subjectFor, fail } from '../access.js'
import { resolveUploadPath } from '../../files/storage/paths.js'
import { getEffectiveDeadline } from '../assignmentDeadlines.js'
import { assignmentGroupMembers, assignmentGroupMembersForGroups } from '../groupMembers.js'
import { submissionTables } from './submissionTables.js'
import { isRegularStudentSql, isTestStudentSql } from '../memberRules.js'
import { resubmissionRule } from './submitPermissions.js'
import { readJsonObject } from '../../base/readJson.js'

export { assignmentGroupMembers }

export function currentSubmission(assignment, subject, studentId, summary = false) {
  const columns = summary ? 'submit_count,status' : '*'
  if (subject.not_assigned) return null
  if (subject.group)
    return db
      .prepare(`SELECT ${columns} FROM group_submissions WHERE assignment_group_id=?`)
      .get(subject.group.id)
  return db
    .prepare(`SELECT ${columns} FROM submissions WHERE assignment_id=? AND student_id=?`)
    .get(assignment.id, studentId)
}

// A supplied null means the submission was already read and does not exist.
export function studentContext(
  assignment,
  subject,
  row = currentSubmission(assignment, subject, subject.student_id),
) {
  const canSave =
    subject.can_submit &&
    assignment.status === 'published' &&
    assignment.course_status !== 'archived' &&
    !resubmissionRule(row, assignment).error
  return {
    ...subject,
    can_submit: Boolean(canSave),
    effective_deadline: subject.not_assigned
      ? null
      : getEffectiveDeadline(assignment, subject).deadline,
    members: subject.group ? assignmentGroupMembers(subject.group.id) : [],
  }
}

export function studentView(row) {
  if (!row) return null
  const {
    score: _score,
    grade_version: _gradeVersion,
    excellent: _excellent,
    graded_at: _graded_at,
    file_url: _file_url,
    ...safe
  } = row
  const actor = row.submitted_by
    ? db.prepare('SELECT name,username FROM users WHERE id=?').get(row.submitted_by)
    : null
  return {
    ...submissionView(safe),
    submitted_by_name: actor?.name,
    submitted_by_username: actor?.username,
    api_base: (row.kind === 'group' ? '/group-submissions/' : '/submissions/') + row.id,
    version: row.submit_count,
  }
}
export function submissionAccess(id, user, group = false, write = false, authorizedAssignment) {
  const storage = submissionTables(group)
  const row = group
    ? db
        .prepare(
          'SELECT s.*,g.assignment_id FROM group_submissions s JOIN assignment_groups g ON g.id=s.assignment_group_id WHERE s.id=?',
        )
        .get(id)
    : db.prepare('SELECT * FROM submissions WHERE id=?').get(id)
  if (!row) fail(404, '提交记录不存在')
  const assignment = authorizedAssignment || assignmentAccess(row.assignment_id, user, { write })
  if (user.role === 'student') {
    const subject = subjectFor(assignment, user)
    if (
      group ? subject.assignment_group_id !== row.assignment_group_id : row.student_id !== user.id
    )
      fail(403, '无权访问提交记录')
  }
  return {
    row,
    a: assignment,
    table: storage.ownerTable,
    history: storage.historyTable,
    foreign: storage.historyOwner,
  }
}
function currentFileState(row) {
  return row.file_state === 'available' && !resolveUploadPath(row.file_url, { mustExist: true })
    ? 'missing'
    : row.file_state
}
export function historyRows(id, group = false) {
  const { historyTable, historyOwner, receiptHistory } = submissionTables(group)
  // 必须保留没有回执的旧版本。个人与小组的历史 ID 各自独立。
  return db
    .prepare(
      `
    SELECT h.id,h.was_returned,h.content,h.answer_question,h.file_name,h.file_size,h.file_type,h.file_state,
      h.file_url,h.is_late,h.submitted_at${group ? ',h.submitted_by' : ''},r.receipt_no,r.snapshot_json
    FROM ${historyTable} h
    LEFT JOIN submission_receipts r ON r.${receiptHistory}=h.id
    WHERE h.${historyOwner}=? ORDER BY h.id DESC
  `,
    )
    .all(id)
    .map((entry) => {
      const { file_url, snapshot_json, ...row } = entry
      const snapshot = row.receipt_no
        ? receiptSnapshot({ receipt_no: row.receipt_no, snapshot_json })
        : null
      return submissionView({
        ...row,
        file_state: currentFileState({ file_url, file_state: row.file_state }),
        submit_count: snapshot?.submit_count,
        effective_deadline: snapshot ? (snapshot.effective_deadline ?? null) : undefined,
        preview_count: snapshot?.preview_count,
        ...(group
          ? { submitted_by_name: snapshot?.student?.name, group_name: snapshot?.group?.name }
          : {}),
      })
    })
}
function receiptSnapshot(receipt) {
  const snapshot = readJsonObject(receipt.snapshot_json)
  if (snapshot) return submissionView(snapshot)
  console.warn(`[receipts] 无法读取回执 ${receipt.receipt_no} 的快照`)
  return null
}

export function recoverSubmissionResult(session, sourceKey) {
  for (const group of [false, true]) {
    const { ownerTable, historyTable, historyOwner, receiptHistory } = submissionTables(group)
    const actorColumn = group ? 'h.submitted_by' : 's.student_id'
    const row = db
      .prepare(
        `
      SELECT s.*, r.receipt_no, r.snapshot_json
      FROM submission_receipts r
      JOIN ${historyTable} h ON h.id=r.${receiptHistory}
      JOIN ${ownerTable} s ON s.id=h.${historyOwner}
      WHERE r.assignment_id=? AND ${actorColumn}=? AND h.file_url=? AND s.file_url=? AND s.submit_count=?
    `,
      )
      .get(session.assignment_id, session.actor_id, sourceKey, sourceKey, session.base_version + 1)
    if (!row) continue
    const { snapshot_json: snapshotJson, ...submission } = row
    const snapshot = readJsonObject(snapshotJson)
    if (snapshot)
      return studentView({
        ...submission,
        preview_count: snapshot.preview_count,
        kind: group ? 'group' : 'individual',
      })
  }
  return null
}
export function receipts(id, group = false) {
  const {
    historyTable: history,
    historyOwner: foreign,
    receiptHistory: receiptForeign,
  } = submissionTables(group)
  return db
    .prepare(
      `SELECT r.receipt_no,r.snapshot_json,r.created_at,h.file_state,h.file_url FROM submission_receipts r JOIN ${history} h ON h.id=r.${receiptForeign} WHERE h.${foreign}=? ORDER BY r.id DESC`,
    )
    .all(id)
    .map((receipt) => ({
      receipt_no: receipt.receipt_no,
      created_at: receipt.created_at,
      snapshot: receiptSnapshot(receipt),
      current_file_state: currentFileState(receipt),
    }))
}
function addTeacherDetails(rows, group = false, includeDetails = true) {
  const ids = rows.map((row) => row.id).filter(Boolean),
    filesById = new Map(),
    membersByGroup = new Map(),
    previewsById = new Map()
  if (includeDetails && ids.length) {
    const { historyTable: history, historyOwner: foreign } = submissionTables(group)
    for (const file of db
      .prepare(
        `SELECT ${foreign} owner_id,id history_id,file_name,file_size,file_type,content,answer_question,submitted_at,is_late FROM ${history} WHERE ${foreign} IN (${placeholders(ids)}) AND file_state IN ('available','online') ORDER BY id`,
      )
      .all(...ids)) {
      const { owner_id, ...view } = file,
        files = filesById.get(owner_id) || []
      files.push(view)
      filesById.set(owner_id, files)
    }
    // 预览图：每个提交只挂最近一次历史的图片组，一次批量查询避免列表页 N+1。
    const latestByOwner = new Map(
      db
        .prepare(
          `SELECT ${foreign} owner_id,MAX(id) history_id FROM ${history} WHERE ${foreign} IN (${placeholders(ids)}) GROUP BY ${foreign}`,
        )
        .all(...ids)
        .map((row) => [row.owner_id, row.history_id]),
    )
    const prefix = group ? 'group-' : ''
    const column = group ? 'group_submission_history_id' : 'submission_history_id'
    const latestHistoryIds = [...latestByOwner.values()]
    const ownerByHistory = new Map(
      [...latestByOwner].map(([owner, historyId]) => [historyId, owner]),
    )
    if (latestHistoryIds.length)
      for (const preview of db
        .prepare(
          `SELECT ${column} history_id,id,original_name,file_size,sort_order,thumbnail_url FROM submission_preview_images WHERE ${column} IN (${placeholders(latestHistoryIds)}) AND file_state='available' ORDER BY sort_order,id`,
        )
        .all(...latestHistoryIds)) {
        const owner = ownerByHistory.get(preview.history_id)
        const previewRows = previewsById.get(owner) || []
        previewRows.push({
          id: preview.id,
          name: preview.original_name,
          size: preview.file_size,
          order: preview.sort_order,
          thumbnail: preview.thumbnail_url
            ? `/api/${prefix}submission-previews/${preview.id}/thumbnail`
            : null,
          preview: `/api/${prefix}submission-previews/${preview.id}/file`,
        })
        previewsById.set(owner, previewRows)
      }
  }
  if (group) {
    const groupIds = rows.map((row) => row.assignment_group_id).filter(Boolean)
    if (groupIds.length)
      for (const member of assignmentGroupMembersForGroups(groupIds)) {
        const members = membersByGroup.get(member.assignment_group_id) || []
        members.push(member)
        membersByGroup.set(member.assignment_group_id, members)
      }
  }
  return rows.map((row) => {
    const { file_url: _file_url, _assignment_id, ...safe } = row
    const previews = previewsById.get(row.id) || []
    return {
      ...submissionView(safe),
      assignment_id: row.assignment_id ?? _assignment_id,
      files: (filesById.get(row.id) || []).map((file) => submissionView(file, row)),
      preview_count: previews.length,
      previews,
      members: group ? membersByGroup.get(row.assignment_group_id) || [] : undefined,
      kind: group ? 'group' : 'individual',
      api_base: (group ? '/group-submissions/' : '/submissions/') + row.id,
    }
  })
}
export function listAssignmentRows(assignment, { includeDetails = true } = {}) {
  const group = assignment.work_mode === 'group'
  const submissionColumns = includeDetails
    ? 's.*'
    : 's.id,s.status,s.grade_version,s.score,s.comment,s.returned_reason,s.is_late,s.submit_count,s.submitted_at'
  const rows = group
    ? db
        .prepare(
          `SELECT ${submissionColumns},g.assignment_id _assignment_id,g.id assignment_group_id,g.name name,g.name username,actor.name submitted_by_name,actor.username submitted_by_username,(EXISTS(SELECT 1 FROM assignment_group_members m WHERE m.assignment_group_id=g.id) AND NOT EXISTS(SELECT 1 FROM assignment_group_members m WHERE m.assignment_group_id=g.id AND ${isRegularStudentSql('m.name_snapshot')})) is_test_student FROM assignment_groups g LEFT JOIN group_submissions s ON s.assignment_group_id=g.id LEFT JOIN users actor ON actor.id=s.submitted_by WHERE g.assignment_id=? ORDER BY g.id`,
        )
        .all(assignment.id)
    : db
        .prepare(
          `SELECT ${submissionColumns},? _assignment_id,u.id student_id,u.username,u.name,u.status user_status,(${isTestStudentSql('u.name')}) is_test_student FROM course_students cs JOIN users u ON u.id=cs.student_id LEFT JOIN submissions s ON s.student_id=u.id AND s.assignment_id=? WHERE cs.course_id=? ORDER BY COALESCE(cs.sort_order,cs.id),cs.id`,
        )
        .all(assignment.id, assignment.id, assignment.course_id)
  return addTeacherDetails(rows, group, includeDetails)
}
// 某作业已生效的缺勤记0 分记录（个人与小组两种主体），供 mergeAbsenceMarks 合并进列表行。
export function listAbsenceMarks(assignmentId) {
  return db
    .prepare(
      'SELECT student_id,assignment_group_id,graded_at FROM absence_grade_marks WHERE assignment_id=?',
    )
    .all(assignmentId)
}
export function listStudentRows(courseId, studentId, assignmentId = null) {
  const assignmentFilter = assignmentId ? ' AND a.id=?' : ''
  const params = [studentId, courseId, ...(assignmentId ? [assignmentId] : [])]
  const individual = db
    .prepare(
      `SELECT s.*,a.id _assignment_id,a.title,a.deadline,u.id student_id,u.username,u.name,u.status user_status
  FROM assignments a JOIN course_students cs ON cs.course_id=a.course_id AND cs.student_id=? JOIN users u ON u.id=cs.student_id
  LEFT JOIN submissions s ON s.assignment_id=a.id AND s.student_id=u.id
  WHERE a.course_id=? AND a.work_mode<>'group'${assignmentFilter} ORDER BY a.id DESC`,
    )
    .all(...params)
  const groups = db
    .prepare(
      `SELECT s.*,a.id _assignment_id,a.title,a.deadline,g.id assignment_group_id,g.name name,g.name username,actor.name submitted_by_name,actor.username submitted_by_username
  FROM assignments a JOIN assignment_group_members member ON member.assignment_id=a.id AND member.student_id=?
  JOIN assignment_groups g ON g.id=member.assignment_group_id LEFT JOIN group_submissions s ON s.assignment_group_id=g.id
  LEFT JOIN users actor ON actor.id=s.submitted_by WHERE a.course_id=? AND a.work_mode='group'${assignmentFilter} ORDER BY a.id DESC`,
    )
    .all(...params)
  return [...addTeacherDetails(individual, false), ...addTeacherDetails(groups, true)].sort(
    (left, right) => right.assignment_id - left.assignment_id,
  )
}
