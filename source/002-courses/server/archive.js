import { db } from '../../_app/server/src/database/db.js'
import { courseAccess, fail, requireRole } from '../../_shared/server/shared/business/access.js'
import { nowText, validTime } from '../../_shared/server/shared/base/time.js'
import { cancelCourseUploads } from '../../_shared/server/shared/files/upload/uploadSessions.js'

export function courseActivityTimes(body, course = {}) {
  const times = ['activity_start_at', 'activity_end_at'].map((field) => {
    const value = body[field] === undefined ? course[field] : body[field]
    if (value == null || value === '') return null
    if (typeof value !== 'string' || !validTime(value)) fail(400, '活动时间格式无效')
    return value
  })
  if (times[0] && times[1] && times[0] > times[1]) fail(400, '活动结束时间不能早于开始时间')
  return times
}

export function archiveCourse(courseId, user) {
  requireRole(user, 'teacher')
  return db.transaction(() => {
    const course = courseAccess(courseId, user)
    if (course.status !== 'active') fail(409, '课程已归档，无需重复操作')
    db.prepare("UPDATE courses SET status='archived',archived_at=? WHERE id=?").run(
      nowText(),
      course.id,
    )
    db.prepare(
      "UPDATE extension_requests SET status='cancelled',decision_reason='课程归档',decided_at=? WHERE status='pending' AND assignment_id IN (SELECT id FROM assignments WHERE course_id=?)",
    ).run(nowText(), course.id)
    cancelCourseUploads(course.id)
    return { message: '课程已归档' }
  })()
}
