import { db } from '../../_app/server/src/database/db.js'
import { isRegularStudentSql } from '../../_shared/server/shared/business/memberRules.js'
import { descriptionView } from '../../_shared/server/shared/business/responseViews.js'

export function buildCourseResponse(course) {
  const result = { ...course, group_enabled: Boolean(course.group_enabled) }
  delete result.invite_code
  if (course.course_type === 'temporary') {
    const activity = db.prepare(`
      SELECT CASE WHEN EXISTS (SELECT 1 FROM assignments WHERE course_id=? AND status='published')
        THEN 'active'
        WHEN EXISTS (SELECT 1 FROM assignments WHERE course_id=? AND status='closed')
        THEN 'ended' ELSE 'draft' END AS state
    `)
    result.activity_state =
      course.status === 'archived' ? 'archived' : activity.get(course.id, course.id).state
  }
  return descriptionView(result)
}

export function listTeacherCourses(teacherId) {
  return db
    .prepare(
      `WITH ranked_assignments AS (
      SELECT a.id,a.course_id,a.title,a.deadline,a.work_mode,
        row_number() OVER (
          PARTITION BY a.course_id
          ORDER BY
            CASE WHEN a.deadline>=datetime('now','+08:00') THEN 0 ELSE 1 END,
            CASE WHEN a.deadline>=datetime('now','+08:00') THEN a.deadline END,
            CASE WHEN a.deadline<datetime('now','+08:00') THEN a.deadline END DESC,
            a.id
        ) due_rank
      FROM assignments a WHERE a.status='published' AND a.deadline IS NOT NULL
    )
    SELECT c.*,
      (SELECT count(*) FROM course_students cs JOIN users u ON u.id=cs.student_id
        WHERE cs.course_id=c.id AND ${isRegularStudentSql('u.name')}) student_count,
      (SELECT count(*) FROM assignments a WHERE a.course_id=c.id) assignment_count,
      latest.id latest_assignment_id,latest.title latest_assignment_title,latest.deadline latest_assignment_deadline,
      latest.work_mode latest_work_mode,
      CASE WHEN latest.id IS NULL THEN NULL
        WHEN latest.work_mode='group' THEN (
          SELECT count(*) FROM assignment_groups g WHERE g.assignment_id=latest.id
            AND EXISTS (SELECT 1 FROM assignment_group_members m
              WHERE m.assignment_group_id=g.id AND ${isRegularStudentSql('m.name_snapshot')})
        )
        ELSE (SELECT count(*) FROM course_students cs JOIN users u ON u.id=cs.student_id
          WHERE cs.course_id=c.id AND ${isRegularStudentSql('u.name')})
      END latest_expected_count,
      CASE WHEN latest.id IS NULL THEN NULL
        WHEN latest.work_mode='group' THEN (
          SELECT count(*) FROM assignment_groups g
          WHERE g.assignment_id=latest.id
            AND EXISTS (SELECT 1 FROM assignment_group_members m
              WHERE m.assignment_group_id=g.id AND ${isRegularStudentSql('m.name_snapshot')})
            AND NOT EXISTS (SELECT 1 FROM group_submissions s WHERE s.assignment_group_id=g.id)
        )
        ELSE (SELECT count(*) FROM course_students cs JOIN users u ON u.id=cs.student_id
          WHERE cs.course_id=c.id AND ${isRegularStudentSql('u.name')}
            AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.assignment_id=latest.id AND s.student_id=u.id)
        )
      END latest_unsubmitted_count,
      (SELECT count(*) FROM submissions s JOIN assignments a ON a.id=s.assignment_id
        JOIN users u ON u.id=s.student_id
        WHERE a.course_id=c.id AND s.status='submitted' AND ${isRegularStudentSql('u.name')})
      + (SELECT count(*) FROM group_submissions s JOIN assignment_groups g ON g.id=s.assignment_group_id
        JOIN assignments a ON a.id=g.assignment_id
        WHERE a.course_id=c.id AND s.status='submitted'
          AND EXISTS (SELECT 1 FROM assignment_group_members m
            WHERE m.assignment_group_id=g.id AND ${isRegularStudentSql('m.name_snapshot')})
      ) pending_review_count
    FROM courses c
    LEFT JOIN ranked_assignments latest ON latest.course_id=c.id AND latest.due_rank=1
    WHERE c.teacher_id=? ORDER BY c.status='active' DESC,c.created_at DESC`,
    )
    .all(teacherId)
    .map(buildCourseResponse)
}
