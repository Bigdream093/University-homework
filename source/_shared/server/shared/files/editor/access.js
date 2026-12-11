import { db } from '../../../../../_app/server/src/database/db.js'
import { imageIds } from '../../base/content.js'
import { fail } from '../../business/access.js'

export function canReadEditorImage(row, user) {
  const ownsSource =
    user.role === 'teacher' &&
    db.prepare('SELECT 1 FROM courses WHERE id=? AND teacher_id=?').get(row.course_id, user.id)
  const ownUpload =
    row.uploader_id === user.id &&
    db
      .prepare('SELECT 1 FROM course_students WHERE course_id=? AND student_id=?')
      .get(row.course_id, user.id)
  let allowed = !!ownsSource || !!ownUpload
  if (!allowed) {
    const courses =
      user.role === 'teacher'
        ? db.prepare('SELECT id FROM courses WHERE teacher_id=?').all(user.id)
        : db.prepare('SELECT course_id AS id FROM course_students WHERE student_id=?').all(user.id)
    for (const course of courses) {
      const rows = db
        .prepare(
          `SELECT description AS content FROM assignments WHERE course_id=? AND description_format='html' ${user.role === 'student' ? "AND status IN ('published','closed')" : ''}
        UNION ALL SELECT content FROM notices WHERE course_id=? AND content_format='html' ${user.role === 'student' ? "AND status='published'" : ''}`,
        )
        .all(course.id, course.id)
      if (user.role === 'teacher')
        rows.push(
          ...db
            .prepare(
              "SELECT r.content FROM notice_revisions r JOIN notices n ON n.id=r.notice_id WHERE n.course_id=? AND r.content_format='html'",
            )
            .all(course.id),
        )
      if (rows.some((item) => imageIds(item.content).has(row.id))) {
        allowed = true
        break
      }
    }
  }
  return allowed
}

export function validateEditorImages(content, format, user) {
  if (format !== 'html') return
  for (const id of imageIds(content)) {
    const row = db.prepare('SELECT * FROM editor_images WHERE id=?').get(id)
    if (!row || !canReadEditorImage(row, user)) fail(403, '正文包含不存在或无权使用的图片')
  }
}
