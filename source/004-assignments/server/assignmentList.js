import { db } from '../../_app/server/src/database/db.js'
import { courseAccess } from '../../_shared/server/shared/business/access.js'
import { nowText } from '../../_shared/server/shared/base/time.js'
import { listStudentAssignmentCards } from '../../_shared/server/shared/business/studentAssignmentCards.js'
import { isRegularStudentSql } from '../../_shared/server/shared/business/memberRules.js'

export const scoreLockedSql = `(
  EXISTS(SELECT 1 FROM submissions s WHERE s.assignment_id=assignments.id AND s.score IS NOT NULL)
  OR EXISTS(SELECT 1 FROM assignment_groups g JOIN group_submissions s ON s.assignment_group_id=g.id
    WHERE g.assignment_id=assignments.id AND s.score IS NOT NULL)
  OR EXISTS(SELECT 1 FROM absence_grade_marks m WHERE m.assignment_id=assignments.id)
)`

function withTeacherStats(rows, courseId) {
  const roster = db
    .prepare(
      `SELECT count(*) total,sum(${isRegularStudentSql('u.name')}) counted FROM course_students cs JOIN users u ON u.id=cs.student_id WHERE cs.course_id=?`,
    )
    .get(courseId)
  const individual = new Map(
    db
      .prepare(
        `SELECT s.assignment_id,sum(${isRegularStudentSql('u.name')}) submitted,
  sum(s.status='submitted' AND ${isRegularStudentSql('u.name')}) pending_review,sum(s.status='returned') returned
  FROM submissions s JOIN assignments a ON a.id=s.assignment_id JOIN users u ON u.id=s.student_id WHERE a.course_id=? GROUP BY s.assignment_id`,
      )
      .all(courseId)
      .map((row) => [row.assignment_id, row]),
  )
  const groups = new Map(
    db
      .prepare(
        `SELECT g.assignment_id,count(*) total_expected,
  sum(EXISTS(SELECT 1 FROM assignment_group_members m WHERE m.assignment_group_id=g.id AND ${isRegularStudentSql('m.name_snapshot')})) expected,
  sum(CASE WHEN s.id IS NOT NULL AND EXISTS(SELECT 1 FROM assignment_group_members m WHERE m.assignment_group_id=g.id AND ${isRegularStudentSql('m.name_snapshot')}) THEN 1 ELSE 0 END) submitted,
  coalesce(sum(CASE WHEN s.status='submitted' AND EXISTS(SELECT 1 FROM assignment_group_members m WHERE m.assignment_group_id=g.id AND ${isRegularStudentSql('m.name_snapshot')}) THEN 1 ELSE 0 END),0) pending_review,coalesce(sum(s.status='returned'),0) returned
  FROM assignment_groups g LEFT JOIN group_submissions s ON s.assignment_group_id=g.id
  WHERE g.assignment_id IN (SELECT id FROM assignments WHERE course_id=?) GROUP BY g.assignment_id`,
      )
      .all(courseId)
      .map((row) => [row.assignment_id, row]),
  )
  return rows.map((assignment) => {
    const stats =
      assignment.work_mode === 'group'
        ? groups.get(assignment.id) || {}
        : individual.get(assignment.id) || {}
    const expected =
      assignment.work_mode === 'group' ? Number(stats.total_expected || 0) : roster.total
    const unsubmittedExpected =
      assignment.work_mode === 'group' ? Number(stats.expected || 0) : Number(roster.counted || 0)
    return {
      ...assignment,
      has_submissions: Number(stats.submitted || 0) > 0,
      expected_count: expected,
      unsubmitted_expected_count: unsubmittedExpected,
      unsubmitted_count: Math.max(0, unsubmittedExpected - Number(stats.submitted || 0)),
      pending_review_count: Number(stats.pending_review || 0),
      returned_count: Number(stats.returned || 0),
    }
  })
}
export function listCourseAssignments(courseId, user) {
  const course = courseAccess(courseId, user)
  if (user.role === 'student') return listStudentAssignmentCards(user.id, course.id)
  const rows = db
    .prepare(
      `SELECT *, ${scoreLockedSql} AS score_locked FROM assignments WHERE course_id=? ORDER BY sort_order,id`,
    )
    .all(course.id)
  const at = nowText()
  return withTeacherStats(rows, course.id).map((assignment) => ({ ...assignment, server_now: at }))
}
