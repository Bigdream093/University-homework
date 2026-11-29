import { Router } from 'express'
import multer from 'multer'
import bcrypt from 'bcryptjs'
import { db } from '../../../database/db.js'
import { auth } from '../../../shared/base/requireAuth.js'
import { teacherOnly } from '../../../shared/base/roles.js'
import { courseAccess, fail, idValue } from '../../../shared/business/access.js'
import { importStudents } from './import.js'
import { listCourseStudents, nextStudentOrder } from './queries.js'
import { removeStudent } from './deletion.js'
import { reactivateDetachedStudent } from './accounts.js'

const router = Router()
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

router.post(
  '/courses/:id/students/import',
  auth,
  teacherOnly,
  memoryUpload.single('file'),
  async (req, res) => {
    const course = ownCourse(req.params.id, req.user.id)
    if (!req.file) return res.status(400).json({ message: '请选择Excel文件' })
    res.json(await importStudents(req.file.buffer, course.id))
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
  if (!user) {
    const info = db
      .prepare(
        "INSERT INTO users(username,password_hash,name,role,created_at) VALUES(?,?,?,'student',datetime('now','+08:00'))",
      )
      .run(username, bcrypt.hashSync('123456', 10), name)
    user = { id: info.lastInsertRowid }
  }
  if (user.role && user.role !== 'student') fail(400, '该账号不是学生账号')
  const membership = db
    .prepare('SELECT id FROM course_students WHERE course_id=? AND student_id=?')
    .get(req.params.id, user.id)
  const reactivated =
    !membership &&
    user.status === 'disabled' &&
    reactivateDetachedStudent(user, bcrypt.hashSync('123456', 10))
  const nextOrder = nextStudentOrder(req.params.id)
  const info = db
    .prepare(
      "INSERT OR IGNORE INTO course_students(course_id,student_id,sort_order,joined_at) VALUES(?,?,?,datetime('now','+08:00'))",
    )
    .run(req.params.id, user.id, nextOrder)
  res.status(info.changes ? 201 : 200).json({
    reactivated,
    message: reactivated
      ? '学生已重新加入，初始密码已重置为123456'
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
  db.prepare(
    "UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=? AND role='student'",
  ).run(bcrypt.hashSync('123456', 10), req.params.id)
  res.json({ message: '密码已重置为123456' })
})

export default router
