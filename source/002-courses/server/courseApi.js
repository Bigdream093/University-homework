import { Router } from 'express'
import { db } from '../../_app/server/src/database/db.js'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { teacherOnly, studentOnly } from '../../_shared/server/shared/base/roles.js'
import { deleteCourse } from './deletion.js'
import {
  courseAccess,
  fail,
  idValue,
  textValue,
} from '../../_shared/server/shared/business/access.js'
import { courseActivityTimes, archiveCourse } from './archive.js'
import { buildCourseResponse, listTeacherCourses } from './queries.js'
import { LIMITS } from '../../_shared/server/shared/base/limits.js'
import { isRegularStudentSql } from '../../_shared/server/shared/business/memberRules.js'

const router = Router()
const ownCourse = (id, teacherId) =>
  courseAccess(id, { id: teacherId, role: 'teacher' }, { write: true })
router.get('/courses', auth, teacherOnly, (req, res) => res.json(listTeacherCourses(req.user.id)))
router.post('/courses/:id/archive', auth, teacherOnly, (req, res) =>
  res.json(archiveCourse(req.params.id, req.user)),
)
router.post('/courses/:id/restore', auth, teacherOnly, (req, res) => {
  const course = db
    .prepare('SELECT * FROM courses WHERE id=? AND teacher_id=?')
    .get(req.params.id, req.user.id)
  if (!course) return res.status(404).json({ message: '课程不存在' })
  db.prepare("UPDATE courses SET status='active',archived_at=NULL WHERE id=?").run(course.id)
  res.json({ message: '课程已恢复' })
})

router.post('/courses', auth, teacherOnly, (req, res) => {
  if (!String(req.body.name || '').trim())
    return res.status(400).json({ message: '课程名称不能为空' })
  const type = req.body.course_type ?? 'regular'
  if (!['regular', 'temporary'].includes(type)) fail(400, '无效的课程类型')
  const temporary = type === 'temporary'
  const times = temporary ? courseActivityTimes(req.body) : [null, null]
  const info = db
    .prepare(
      "INSERT INTO courses(name,code,description,teacher_id,semester,course_type,activity_start_at,activity_end_at,created_at) VALUES(?,?,?,?,?,?,?,?,datetime('now','+08:00'))",
    )
    .run(
      String(req.body.name).trim(),
      String(req.body.code || '').trim(),
      String(req.body.description || '').trim(),
      req.user.id,
      textValue(req.body.semester, '学期', LIMITS.courseSemester, false),
      type,
      ...times,
    )
  const course = db.prepare('SELECT * FROM courses WHERE id=?').get(info.lastInsertRowid)
  res.status(201).json(buildCourseResponse(course))
})

router.get('/courses/:id', auth, (req, res) => {
  const course = db.prepare('SELECT * FROM courses WHERE id=?').get(req.params.id)
  if (!course) return res.status(404).json({ message: '课程不存在' })
  const allowed =
    req.user.role === 'teacher'
      ? course.teacher_id === req.user.id
      : db
          .prepare('SELECT 1 FROM course_students WHERE course_id=? AND student_id=?')
          .get(course.id, req.user.id)
  if (!allowed) return res.status(403).json({ message: '无权访问该课程' })
  const result = buildCourseResponse(course)
  if (req.user.role === 'teacher')
    result.student_count = db
      .prepare(
        `SELECT count(*) count FROM course_students cs JOIN users u ON u.id=cs.student_id
        WHERE cs.course_id=? AND ${isRegularStudentSql('u.name')}`,
      )
      .get(course.id).count
  if (req.user.role === 'student')
    result.unread_notice_count = db
      .prepare(
        `SELECT count(*) count FROM notices n WHERE n.course_id=? AND ?='active' AND n.status='published'
        AND NOT EXISTS (SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.student_id=? AND r.last_seen_revision>=n.content_revision)`,
      )
      .get(course.id, course.status, req.user.id).count
  res.json(result)
})

router.put('/courses/:id', auth, teacherOnly, (req, res) => {
  const course = ownCourse(req.params.id, req.user.id)
  const name = String(req.body.name || '').trim()
  if (!name) return res.status(400).json({ message: '课程名称不能为空' })
  if (course.course_type === 'temporary') {
    db.prepare(
      'UPDATE courses SET name=?,description=?,activity_start_at=?,activity_end_at=? WHERE id=?',
    ).run(
      name,
      String(req.body.description || '').trim(),
      ...courseActivityTimes(req.body, course),
      course.id,
    )
    return res.json(
      buildCourseResponse(db.prepare('SELECT * FROM courses WHERE id=?').get(course.id)),
    )
  }
  const semester =
    req.body.semester === undefined
      ? null
      : textValue(req.body.semester, '学期', LIMITS.courseSemester, false)
  db.prepare(
    'UPDATE courses SET name=?,code=?,description=?,semester=COALESCE(?,semester) WHERE id=?',
  ).run(
    name,
    String(req.body.code || '').trim(),
    String(req.body.description || '').trim(),
    semester,
    req.params.id,
  )
  res.json(buildCourseResponse(db.prepare('SELECT * FROM courses WHERE id=?').get(req.params.id)))
})

router.delete('/courses/:id', auth, teacherOnly, (req, res) => {
  ownCourse(req.params.id, req.user.id)
  deleteCourse(idValue(req.params.id), req.user)
  res.json({ message: '课程已删除' })
})

router.get('/my/courses', auth, studentOnly, (req, res) => {
  res.json(
    db
      .prepare(
        `SELECT c.*,
    (SELECT count(*) FROM assignments a WHERE a.course_id=c.id AND a.status='published') assignment_count
    ,(SELECT count(*) FROM notices n WHERE n.course_id=c.id AND c.status='active' AND n.status='published' AND NOT EXISTS (SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.student_id=cs.student_id AND r.last_seen_revision>=n.content_revision)) unread_notice_count
    FROM course_students cs JOIN courses c ON c.id=cs.course_id WHERE cs.student_id=? ORDER BY c.status='active' DESC,cs.joined_at DESC`,
      )
      .all(req.user.id)
      .map(buildCourseResponse),
  )
})

export default router
