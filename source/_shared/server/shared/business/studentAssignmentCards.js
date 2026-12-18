import { db } from '../../../../_app/server/src/database/db.js'
import { nowText } from '../base/time.js'
import { canSubmitAssignment, resubmissionRule } from './submissions/submitPermissions.js'

// Only the student list projection is loaded here. Assignment detail owns rich text and questions.
export function listStudentAssignmentCards(studentId, courseId = null) {
  const scope = courseId == null ? "AND c.status='active'" : 'AND c.id=@courseId'
  const rows = db
    .prepare(
      `SELECT a.id,a.course_id,a.title,a.assignment_summary,a.type,a.status,a.deadline,
        a.work_mode,a.group_submit_policy,a.total_score,a.counts_toward_grade,a.allow_resubmit_count,
        c.status AS course_status,g.id AS group_id,g.submitter_id,
        coalesce(gsub.status,s.status) AS submission_status,
        coalesce(gsub.submitted_at,s.submitted_at) AS submitted_at,
        coalesce(gsub.returned_reason,s.returned_reason) AS returned_reason,
        coalesce(gsub.resubmit_count,s.resubmit_count) AS resubmit_count,
        CASE WHEN a.deadline IS NULL THEN NULL WHEN g.id IS NULL THEN (
          SELECT max(e.approved_deadline) FROM extension_requests e
          WHERE e.assignment_id=a.id AND e.status='approved'
            AND e.student_id=@studentId AND e.assignment_group_id IS NULL
        ) ELSE (
          SELECT max(e.approved_deadline) FROM extension_requests e
          WHERE e.assignment_id=a.id AND e.status='approved' AND e.assignment_group_id=g.id
        ) END AS extension_deadline
      FROM course_students cs JOIN courses c ON c.id=cs.course_id
      JOIN assignments a ON a.course_id=c.id
      LEFT JOIN assignment_group_members m
        ON a.work_mode='group' AND m.assignment_id=a.id AND m.student_id=@studentId
      LEFT JOIN assignment_groups g ON g.id=m.assignment_group_id AND g.assignment_id=a.id
      LEFT JOIN submissions s ON a.work_mode!='group' AND s.assignment_id=a.id AND s.student_id=@studentId
      LEFT JOIN group_submissions gsub ON gsub.assignment_group_id=g.id
      WHERE cs.student_id=@studentId AND a.status IN ('published','closed') ${scope}
      ORDER BY a.course_id,a.sort_order,a.id`,
    )
    .all({ studentId, courseId })
  const at = nowText()
  return rows.map(
    ({
      course_status,
      group_id,
      submitter_id,
      resubmit_count,
      extension_deadline,
      group_submit_policy,
      allow_resubmit_count,
      returned_reason,
      ...assignment
    }) => {
      const group = group_id == null ? null : { id: group_id, submitter_id }
      const notAssigned = assignment.work_mode === 'group' && !group
      const submission = assignment.submission_status
        ? { status: assignment.submission_status, resubmit_count }
        : null
      const allowed =
        canSubmitAssignment(
          { ...assignment, group_submit_policy },
          course_status,
          group,
          studentId,
        ) && !resubmissionRule(submission, { allow_resubmit_count }).error
      return {
        ...assignment,
        can_submit: allowed,
        not_assigned: notAssigned,
        group_readonly: Boolean(
          group && group_submit_policy !== 'any' && submitter_id !== studentId,
        ),
        returned_reason: assignment.submission_status === 'returned' ? returned_reason : undefined,
        effective_deadline: notAssigned
          ? null
          : extension_deadline > assignment.deadline
            ? extension_deadline
            : assignment.deadline || null,
        server_now: at,
      }
    },
  )
}
