import bcrypt from 'bcryptjs'
import { db } from '../../../_app/server/src/database/db.js'

export const studentPassword = '123456'

export function createStudentPassword() {
  return { hash: bcrypt.hashSync(studentPassword, 10) }
}

export function isDetachedDisabledStudent(user) {
  if (!user || user.role !== 'student' || user.status !== 'disabled') return false
  return !db.prepare('SELECT 1 FROM course_students WHERE student_id=? LIMIT 1').get(user.id)
}

export function reactivateDetachedStudent(user, credentials) {
  if (!credentials || !isDetachedDisabledStudent(user)) return false
  const result = db
    .prepare(
      `UPDATE users
       SET password_hash=?,status='active',auth_version=auth_version+1
       WHERE id=? AND role='student' AND status='disabled'`,
    )
    .run(credentials.hash, user.id)
  return result.changes > 0
}
