import { Router } from 'express'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { teacherOnly } from '../../_shared/server/shared/base/roles.js'
import { courseAccess, textValue } from '../../_shared/server/shared/business/access.js'
import { copyCourse } from './copyCourse.js'
import { getOperationStatus } from '../../_shared/server/shared/files/upload/requestTracking.js'
import { LIMITS } from '../../_shared/server/shared/base/limits.js'

const router = Router()

router.post('/courses/:id/copy', auth, teacherOnly, async (req, res) => {
  const course = courseAccess(req.params.id, req.user)
  const temporary = course.course_type === 'temporary'
  const name = textValue(req.body.name, '新课程名称', LIMITS.courseName)
  const code = temporary
    ? ''
    : textValue(req.body.code ?? course.code, '课程代码', LIMITS.courseCode, false)
  const semester = temporary
    ? ''
    : textValue(req.body.semester, '学期', LIMITS.courseSemester, false)
  const result = await copyCourse(req, course, {
    name,
    code,
    semester,
    includeMaterials: !temporary && req.body.include_materials !== false,
    includeAssignments: temporary || req.body.include_assignments !== false,
  })
  res.status(result.replayed ? 200 : 201).json(result)
})

router.get('/courses/:id/copy-status/:key', auth, teacherOnly, (req, res) => {
  const course = courseAccess(req.params.id, req.user)
  res.json(getOperationStatus(req.user.id, 'course-copy', course.id, req.params.key))
})

export default router
