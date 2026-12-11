import { Router } from 'express'
import { allowMultipartBody } from '../../../_shared/server/shared/base/requestBody.js'
import multer from 'multer'
import { db } from '../../../_app/server/src/database/db.js'
import { auth } from '../../../_shared/server/shared/base/requireAuth.js'
import { teacherOnly } from '../../../_shared/server/shared/base/roles.js'
import { courseAccess, fail, idValue } from '../../../_shared/server/shared/business/access.js'
import { importStudents } from './import.js'
import { listCourseStudents, nextStudentOrder } from './queries.js'
import { removeStudent } from './deletion.js'
import {
  createStudentPassword,
  isDetachedDisabledStudent,
  reactivateDetachedStudent,
} from './accounts.js'

const router = Router()
export const studentImportRoutes = Router()
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
})
const ownCourse = (id, teacherId) =>
  courseAccess(id, { id: teacherId, role: 'teacher' }, { write: true })
// 账号类管理不要求课程处于进行中：归档课程里的学生也需要重置密码和启停账号。
const ownStudent = (id, teacherId) =>
  db
    .prepare(
      `SELECT u.id FROM users u
  JOIN course_students cs ON cs.student_id=u.id JOIN courses c ON c.id=cs.course_id
  WHERE u.id=? AND u.role='student' AND c.teacher_id=? LIMIT 1`,
    )
    .get(id, teacherId)

studentImportRoutes.post(
  '/courses/:id/students/import',
  allowMultipartBody,
  auth,
  teacherOnly,
  memoryUpload.single('file'),
  async (req, res) => {
    const course = ownCourse(req.params.id, req.user.id)
    if (!req.file) return res.status(400).json({ message: '请选择Excel文件' })
    res.set('Cache-Control', 'no-store').json(await importStudents(req.file.buffer, course.id))
  },
)

router.get('/courses/:id/students', auth, teacherOnly, (req, res) =>
  res.json(listCourseStudents(req.params.id, req.user)),
)

router.post('/courses/:id/students', auth, teacherOnly, (req, res) => {
  ownCourse(req.params.id, req.user.id)
  const username = String(req.body.username || '').trim(),
    name = String(req.body.name || '').trim()
  if (!username || !name) return res.status(400).json({ message: '学号和姓名不能为空' })
  let user = db.prepare('SELECT * FROM users WHERE username=?').get(username)
  let credentials
  if (!user) {
    credentials = createStudentPassword({ initial: true })
    const info = db
      .prepare(
        "INSERT INTO users(username,password_hash,name,role,created_at) VALUES(?,?,?,'student',datetime('now','+08:00'))",
      )
      .run(username, credentials.hash, name)
    user = { id: info.lastInsertRowid }
  }
  if (user.role && user.role !== 'student') fail(400, '该账号不是学生账号')
  const membership = db
    .prepare('SELECT id FROM course_students WHERE course_id=? AND student_id=?')
    .get(req.params.id, user.id)
  const reactivating = !membership && isDetachedDisabledStudent(user)
  if (reactivating) credentials = createStudentPassword()
  const reactivated = reactivating && reactivateDetachedStudent(user, credentials)
  const nextOrder = nextStudentOrder(req.params.id)
  const info = db
    .prepare(
      "INSERT OR IGNORE INTO course_students(course_id,student_id,sort_order,joined_at) VALUES(?,?,?,datetime('now','+08:00'))",
    )
    .run(req.params.id, user.id, nextOrder)
  res
    .set('Cache-Control', 'no-store')
    .status(info.changes ? 201 : 200)
    .json({
      reactivated,
      ...(credentials?.temporary ? { temporaryPassword: credentials.password } : {}),
      message: reactivated
        ? '学生已重新加入，密码已重置'
        : user.status === 'disabled'
          ? '学生已加入课程，但账号当前已停用；请先在学生名单中启用账号'
          : info.changes
            ? '学生已加入课程'
            : '学生已在课程中',
    })
})

router.delete('/courses/:id/students/:sid', auth, teacherOnly, (req, res) => {
  const course = ownCourse(req.params.id, req.user.id)
  const removed = removeStudent(course.id, idValue(req.params.sid), req.user)
  if (!removed) fail(404, '学生不存在')
  res.json({ message: '学生已退选并清理本课程个人记录' })
})

router.post('/students/:id/reset-password', auth, teacherOnly, (req, res) => {
  if (!ownStudent(req.params.id, req.user.id))
    return res.status(404).json({ message: '学生不存在' })
  const credentials = createStudentPassword()
  db.prepare(
    "UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=? AND role='student'",
  ).run(credentials.hash, req.params.id)
  res.set('Cache-Control', 'no-store').json({
    message: '密码已重置',
    ...(credentials.temporary ? { temporaryPassword: credentials.password } : {}),
  })
})

export default router
