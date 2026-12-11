import { db } from '../../../_app/server/src/database/db.js'
import { queueCleanup } from '../../../_shared/server/shared/files/storage/service.js'
import { courseAccess, requireRole } from '../../../_shared/server/shared/business/access.js'

function studentInCourse(courseId, studentId) {
  return db
    .prepare(
      `SELECT u.id,u.username,u.name FROM users u JOIN course_students cs ON cs.student_id=u.id
    WHERE cs.course_id=? AND u.id=? AND u.role='student'`,
    )
    .get(courseId, studentId)
}

function individualFiles(courseId, studentId) {
  return db
    .prepare(
      `SELECT s.file_url path FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.course_id=? AND s.student_id=? AND s.file_url IS NOT NULL
    UNION SELECT h.file_url FROM submission_history h JOIN submissions s ON s.id=h.submission_id JOIN assignments a ON a.id=s.assignment_id WHERE a.course_id=? AND s.student_id=? AND h.file_url IS NOT NULL
    UNION SELECT p.file_url FROM submission_preview_images p JOIN submission_history h ON h.id=p.submission_history_id JOIN submissions s ON s.id=h.submission_id JOIN assignments a ON a.id=s.assignment_id WHERE a.course_id=? AND s.student_id=? AND p.file_url IS NOT NULL
    UNION SELECT p.thumbnail_url FROM submission_preview_images p JOIN submission_history h ON h.id=p.submission_history_id JOIN submissions s ON s.id=h.submission_id JOIN assignments a ON a.id=s.assignment_id WHERE a.course_id=? AND s.student_id=? AND p.thumbnail_url IS NOT NULL`,
    )
    .all(courseId, studentId, courseId, studentId, courseId, studentId, courseId, studentId)
    .map((row) => row.path)
}

export function removeStudent(courseId, studentId, user) {
  requireRole(user, 'teacher')
  courseAccess(courseId, user, { write: true, teacher: true })
  const student = studentInCourse(courseId, studentId)
  if (!student) return null
  const files = individualFiles(courseId, studentId)
  const sessions = db
    .prepare(
      'SELECT f.temporary_path path FROM upload_session_files f JOIN upload_sessions s ON s.id=f.session_id JOIN assignments a ON a.id=s.assignment_id WHERE a.course_id=? AND s.actor_id=?',
    )
    .all(courseId, studentId)
    .map((row) => row.path)
  db.transaction(() => {
    queueCleanup([...files, ...sessions], '学生退选')
    db.prepare(
      'DELETE FROM submissions WHERE student_id=? AND assignment_id IN (SELECT id FROM assignments WHERE course_id=?)',
    ).run(studentId, courseId)
    db.prepare(
      'DELETE FROM notice_reads WHERE student_id=? AND notice_id IN (SELECT id FROM notices WHERE course_id=?)',
    ).run(studentId, courseId)
    db.prepare(
      'DELETE FROM material_download_events WHERE student_id=? AND material_id IN (SELECT id FROM materials WHERE course_id=?)',
    ).run(studentId, courseId)
    db.prepare(
      'DELETE FROM material_downloads WHERE student_id=? AND material_id IN (SELECT id FROM materials WHERE course_id=?)',
    ).run(studentId, courseId)
    db.prepare(
      'DELETE FROM extension_requests WHERE assignment_id IN (SELECT id FROM assignments WHERE course_id=?) AND (student_id=? OR requester_id=?)',
    ).run(courseId, studentId, studentId)
    db.prepare(
      "DELETE FROM operation_requests WHERE actor_id=? AND kind='submission' AND target_id IN (SELECT id FROM assignments WHERE course_id=?)",
    ).run(studentId, courseId)
    db.prepare(
      'DELETE FROM upload_sessions WHERE actor_id=? AND assignment_id IN (SELECT id FROM assignments WHERE course_id=?)',
    ).run(studentId, courseId)
    db.prepare('DELETE FROM course_group_members WHERE course_id=? AND student_id=?').run(
      courseId,
      studentId,
    )
    db.prepare(
      'UPDATE course_groups SET leader_id=(SELECT MIN(m.student_id) FROM course_group_members m WHERE m.course_group_id=course_groups.id) WHERE course_id=? AND leader_id=?',
    ).run(courseId, studentId)
    db.prepare(
      'DELETE FROM course_groups WHERE course_id=? AND NOT EXISTS(SELECT 1 FROM course_group_members m WHERE m.course_group_id=course_groups.id)',
    ).run(courseId)
    db.prepare(
      `DELETE FROM group_join_requests WHERE student_id=?
      AND group_id IN (SELECT id FROM course_groups WHERE course_id=?)`,
    ).run(studentId, courseId)
    db.prepare(
      `DELETE FROM absence_grade_marks WHERE student_id=? AND assignment_id IN
      (SELECT id FROM assignments WHERE course_id=? AND work_mode<>'group')`,
    ).run(studentId, courseId)
    db.prepare('DELETE FROM course_students WHERE course_id=? AND student_id=?').run(
      courseId,
      studentId,
    )
  })()
  return student
}
