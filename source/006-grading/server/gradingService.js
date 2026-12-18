import { db } from '../../_app/server/src/database/db.js'
import {
  fail,
  idValue,
  requireRole,
  textValue,
} from '../../_shared/server/shared/business/access.js'
import { submissionAccess } from '../../_shared/server/shared/business/submissions/submissionQueries.js'
import { LIMITS } from '../../_shared/server/shared/base/limits.js'
import { parseGradeScore } from '../../_shared/server/shared/business/gradeRules.js'
import { nowText } from '../../_shared/server/shared/base/time.js'
import { getEffectiveDeadline } from '../../_shared/server/shared/business/assignmentDeadlines.js'

export function parseTarget(item) {
  return item.id
    ? { id: idValue(item.id), kind: item.kind }
    : {
        id: null,
        kind: item.kind,
        student_id: item.student_id ? idValue(item.student_id) : null,
        assignment_group_id: item.assignment_group_id ? idValue(item.assignment_group_id) : null,
      }
}

export function applyReview(assignment, teacher, item, identity, action, body) {
  requireRole(teacher, 'teacher')
  const group = identity.kind === 'group'
  if (!['individual', 'group'].includes(identity.kind)) fail(400, '提交类型无效')
  const unassignedStudent = !identity.id && !group && assignment.work_mode === 'group'
  if (!unassignedStudent && group !== (assignment.work_mode === 'group'))
    fail(400, '提交类型与作业不匹配')

  if (identity.id) {
    const access = submissionAccess(identity.id, teacher, group, true, assignment)
    if (access.a.id !== assignment.id) fail(400, '提交记录不属于当前作业')
    if (
      item.expected_status !== undefined &&
      String(item.expected_status) !== String(access.row.status)
    )
      fail(409, '提交状态已变化，请刷新后重新批改')
    if (
      item.expected_submit_count !== undefined &&
      Number(item.expected_submit_count) !== Number(access.row.submit_count)
    )
      fail(409, '学生已重新提交，请刷新后再批改最新版本')
    if (access.row.status === 'returned') fail(409, '该作业已退回，等待学生重新提交后再批改')
    const editingExistingGrade = access.row.status === 'graded'
    if (
      editingExistingGrade &&
      (item.expected_status === undefined || item.expected_submit_count === undefined)
    )
      fail(400, '修改已批改记录须提供原状态和提交版本，请刷新后重试')
    if (
      (editingExistingGrade || item.expected_grade_version !== undefined) &&
      item.expected_grade_version !== access.row.grade_version
    )
      fail(409, '该作业的评分已发生变化，请刷新后重新核对')
    if (access.row.status !== 'submitted' && !editingExistingGrade)
      fail(409, '当前作业状态不支持此操作，请刷新后重试')
    if (action === 'grade') {
      const countsTowardGrade = Boolean(assignment.counts_toward_grade)
      const score = countsTowardGrade
        ? parseGradeScore(body.score, assignment.total_score)
        : access.row.score
      if (!countsTowardGrade && body.score != null) fail(409, '此作业不参与评分，请刷新后重新批改')
      if (countsTowardGrade && score === null)
        fail(400, `成绩必须在 0 到 ${assignment.total_score} 之间`)
      db.prepare(
        `UPDATE ${access.table} SET grade_version=grade_version+1,score=?,comment=?,status='graded',returned_reason=NULL,graded_at=? WHERE id=?`,
      ).run(score, textValue(body.comment, '评语', LIMITS.comment, false), nowText(), access.row.id)
      return countsTowardGrade ? '批改已保存' : '已确认阅览'
    }
    db.prepare(
      `UPDATE ${access.table} SET excellent=0,grade_version=grade_version+1,status='returned',returned_reason=?,score=NULL,comment=NULL,graded_at=NULL WHERE id=?`,
    ).run(textValue(body.returned_reason, '退回原因', LIMITS.reason), access.row.id)
    db.prepare(
      `UPDATE ${access.history} SET was_returned=1 WHERE id=(SELECT MAX(id) FROM ${access.history} WHERE ${access.foreign}=?)`,
    ).run(access.row.id)
    return '已退回'
  }

  if (action !== 'grade' || Number(body.score) !== 0) fail(400, '未交记录只能批量记 0 分')
  if (!assignment.counts_toward_grade) fail(400, '不参与评分的作业不能记零分')
  const markAt = nowText()
  const subject = group
    ? { assignment_group_id: identity.assignment_group_id ?? null, student_id: null }
    : { student_id: identity.student_id ?? null }
  const { deadline } = getEffectiveDeadline(assignment, subject)
  if (
    assignment.status === 'draft' ||
    (deadline ? markAt <= deadline : assignment.status !== 'closed')
  )
    fail(409, '请在有效截止时间之后确认未交记 0 分；无截止时间的作业须先关闭')
  if (group) {
    const target = db
      .prepare(
        'SELECT g.id FROM assignment_groups g WHERE g.id=? AND g.assignment_id=? AND EXISTS (SELECT 1 FROM assignment_group_members m WHERE m.assignment_group_id=g.id)',
      )
      .get(identity.assignment_group_id, assignment.id)
    if (!target) fail(404, '未交小组不属于当前作业')
    if (db.prepare('SELECT 1 FROM group_submissions WHERE assignment_group_id=?').get(target.id))
      fail(409, '该小组已有提交，请刷新后重试')
    db.prepare(
      `INSERT INTO absence_grade_marks(assignment_id,assignment_group_id,graded_by,graded_at)
       VALUES(?,?,?,?) ON CONFLICT(assignment_id,assignment_group_id) WHERE assignment_group_id IS NOT NULL
       DO UPDATE SET graded_by=excluded.graded_by,graded_at=excluded.graded_at`,
    ).run(assignment.id, target.id, teacher.id, markAt)
  } else {
    const target = db
      .prepare(
        `SELECT cs.student_id FROM course_students cs JOIN users u ON u.id=cs.student_id
         WHERE cs.course_id=? AND cs.student_id=? AND u.role='student'`,
      )
      .get(assignment.course_id, identity.student_id)
    if (!target) fail(404, '未交学生不属于当前课程')
    if (
      unassignedStudent &&
      db
        .prepare('SELECT 1 FROM assignment_group_members WHERE assignment_id=? AND student_id=?')
        .get(assignment.id, target.student_id)
    )
      fail(409, '该学生已安排到组，请按小组处理未交记录')
    if (
      db
        .prepare('SELECT 1 FROM submissions WHERE assignment_id=? AND student_id=?')
        .get(assignment.id, target.student_id)
    )
      fail(409, '该学生已有提交，请刷新后重试')
    db.prepare(
      `INSERT INTO absence_grade_marks(assignment_id,student_id,graded_by,graded_at)
       VALUES(?,?,?,?) ON CONFLICT(assignment_id,student_id) WHERE student_id IS NOT NULL
       DO UPDATE SET graded_by=excluded.graded_by,graded_at=excluded.graded_at`,
    ).run(assignment.id, target.student_id, teacher.id, markAt)
  }
  return '未交已记 0 分'
}

export function batchErrorText(error) {
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 500)
    return error.message
  console.error('批量批改发生系统错误', error)
  return '处理失败，请稍后重试'
}
