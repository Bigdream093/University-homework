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
import { listStudentAssignmentCards } from '../../_shared/server/shared/business/studentAssignmentCards.js'
import { studentGroupActionCounts } from '../../_shared/server/shared/business/groupMembers.js'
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

function groupSetting(body, course) {
  if (body.group_enabled === undefined) return course?.group_enabled ?? 0
  if (![true, false, 0, 1].includes(body.group_enabled)) fail(400, '分组作业选项无效')
  if (course?.group_enabled && !body.group_enabled) {
    if (
      db.prepare("SELECT 1 FROM group_formation WHERE course_id=? AND state='open'").get(course.id)
    )
      fail(409, '请先在「分组」中停止学生组队，再关闭分组作业')
    const pending = db
      .prepare(
        "SELECT status FROM assignments WHERE course_id=? AND work_mode='group' AND status IN ('draft','published') ORDER BY status DESC LIMIT 1",
      )
      .get(course.id)
    if (pending)
      fail(
        409,
        pending.status === 'draft'
          ? '课程中还有分组作业草稿，请先处理草稿再关闭分组作业'
          : '请先关闭进行中的分组作业，再关闭课程分组功能',
      )
  }
  return Number(body.group_enabled)
}

function courseType(body, course) {
  const type =
    body.course_type === undefined ? (course?.course_type ?? 'regular') : body.course_type
  if (!['regular', 'temporary'].includes(type)) fail(400, '无效的课程用途')
  return type
}

function courseFields(body, course = {}) {
  for (const key of ['name', 'semester', 'code']) {
    if (body[key] !== undefined && typeof body[key] !== 'string') fail(400, '课程信息格式无效')
  }
  return [
    textValue(body.name === undefined ? course.name : body.name, '课程名称', LIMITS.courseName),
    body.code === undefined
      ? (course.code ?? '')
      : textValue(body.code, '课程代码', LIMITS.courseCode, false),
    body.description === undefined
      ? (course.description ?? '')
      : String(body.description ?? '').trim(),
    body.semester === undefined
      ? (course.semester ?? '')
      : textValue(body.semester, '学期', LIMITS.courseSemester, false),
  ]
}

router.post('/courses', auth, teacherOnly, (req, res) => {
  const body = req.body ?? {}
  const type = courseType(body)
  const times = type === 'temporary' ? courseActivityTimes(body) : [null, null]
  const info = db
    .prepare(
      "INSERT INTO courses(name,code,description,semester,teacher_id,course_type,activity_start_at,activity_end_at,group_enabled,created_at) VALUES(?,?,?,?,?,?,?,?,?,datetime('now','+08:00'))",
    )
    .run(...courseFields(body), req.user.id, type, ...times, groupSetting(body))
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
  if (req.user.role === 'student') {
    result.pending_group_action_count =
      studentGroupActionCounts(req.user.id, course.id).get(course.id) || 0
    result.unread_notice_count = db
      .prepare(
        `SELECT count(*) count FROM notices n WHERE n.course_id=? AND ?='active' AND n.status='published'
        AND NOT EXISTS (SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.student_id=? AND r.last_seen_revision>=n.content_revision)`,
      )
      .get(course.id, course.status, req.user.id).count
  }
  res.json(result)
})

router.put('/courses/:id', auth, teacherOnly, (req, res) => {
  const update = db.transaction(() => {
    const course = ownCourse(req.params.id, req.user.id)
    const body = req.body ?? {}
    const type = courseType(body, course)
    // The regular view hides activity dates; don't erase them when changing purpose.
    const times =
      type === 'temporary'
        ? courseActivityTimes(body, course)
        : [course.activity_start_at, course.activity_end_at]
    db.prepare(
      'UPDATE courses SET name=?,code=?,description=?,semester=?,course_type=?,activity_start_at=?,activity_end_at=?,group_enabled=? WHERE id=?',
    ).run(...courseFields(body, course), type, ...times, groupSetting(body, course), course.id)
    return buildCourseResponse(db.prepare('SELECT * FROM courses WHERE id=?').get(course.id))
  })
  res.json(update.immediate())
})

router.delete('/courses/:id', auth, teacherOnly, (req, res) => {
  ownCourse(req.params.id, req.user.id)
  deleteCourse(idValue(req.params.id), req.user)
  res.json({ message: '课程已删除' })
})

router.get('/my/courses', auth, studentOnly, (req, res) => {
  const groupActions = studentGroupActionCounts(req.user.id)
  const todos = new Map()
  for (const a of listStudentAssignmentCards(req.user.id)) {
    if (!a.can_submit || (a.submission_status && a.submission_status !== 'returned')) continue
    const summary = todos.get(a.course_id) || {
      pending_count: 0,
      returned_count: 0,
      next_deadline: null,
    }
    if (a.submission_status === 'returned') summary.returned_count += 1
    else summary.pending_count += 1
    if (
      a.effective_deadline >= a.server_now &&
      (!summary.next_deadline || a.effective_deadline < summary.next_deadline)
    )
      summary.next_deadline = a.effective_deadline
    todos.set(a.course_id, summary)
  }
  res.json(
    db
      .prepare(
        `SELECT c.*,
    (SELECT count(*) FROM assignments a WHERE a.course_id=c.id AND a.status='published') assignment_count
    ,(SELECT count(*) FROM notices n WHERE n.course_id=c.id AND c.status='active' AND n.status='published' AND NOT EXISTS (SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.student_id=cs.student_id AND r.last_seen_revision>=n.content_revision)) unread_notice_count
    FROM course_students cs JOIN courses c ON c.id=cs.course_id WHERE cs.student_id=? ORDER BY c.status='active' DESC,cs.joined_at DESC`,
      )
      .all(req.user.id)
      .map((course) => ({
        ...buildCourseResponse(course),
        pending_group_action_count: groupActions.get(course.id) || 0,
        ...(todos.get(course.id) || { pending_count: 0, returned_count: 0, next_deadline: null }),
      })),
  )
})

export default router
