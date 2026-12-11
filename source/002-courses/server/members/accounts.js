import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { db } from '../../../_app/server/src/database/db.js'

export function studentPassword({ initial = false } = {}) {
  if (process.env.NODE_ENV !== 'production') return { password: '123456', temporary: 0 }
  return {
    password: initial ? '123456' : randomBytes(12).toString('base64url'),
    temporary: 1,
  }
}

export function createStudentPassword(options) {
  const credentials = studentPassword(options)
  return { ...credentials, hash: bcrypt.hashSync(credentials.password, 10) }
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
