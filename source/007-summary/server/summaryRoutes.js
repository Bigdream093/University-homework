import { Router } from 'express'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { teacherOnly } from '../../_shared/server/shared/base/roles.js'
import { courseAccess } from '../../_shared/server/shared/business/access.js'
import { courseSummary, saveGradeConfig, previewCourseGrades } from './summaryService.js'
import { createWorkbook, sendWorkbook, styledWorksheet } from './workbook.js'

const router = Router()

router.get('/courses/:id/summary', auth, teacherOnly, (req, res) => {
  const course = courseAccess(req.params.id, req.user)
  res.json(courseSummary(course, { includeCells: req.query.view !== 'course-grades' }))
})

router.post('/courses/:id/grade-preview', auth, teacherOnly, (req, res) => {
  const course = courseAccess(req.params.id, req.user)
  res.json(previewCourseGrades(course, req.body))
})

router.put('/courses/:id/grade-config', auth, teacherOnly, (req, res) => {
  const course = courseAccess(req.params.id, req.user, { write: true })
  res.json({ message: '成绩设置已保存', config: saveGradeConfig(course, req.body) })
})

// 导出行序 = 学生名单原序（course_students.sort_order），与汇总页、学生名单页同一排序，不做任何重排。
export async function sendCourseSummary(res, course) {
  const { students } = courseSummary(course, { includeCells: false })
  const workbook = createWorkbook()

  const sheet = styledWorksheet(workbook, '成绩汇总', [
    { header: '姓名', key: 'name', width: 14 },
    { header: '学号', key: 'username', width: 20 },
    { header: '平时成绩', key: 'daily', width: 12 },
    { header: '期末成绩', key: 'final', width: 12 },
    { header: '总成绩', key: 'total', width: 12 },
  ])
  for (const student of students) {
    sheet.addRow({
      name: student.name,
      username: student.username,
      daily: student.scores.daily_score,
      final: student.scores.final_score ?? '—',
      total: student.scores.total_score ?? '—',
    })
  }

  await sendWorkbook(res, workbook, course.name + '-成绩汇总.xlsx')
}

router.get('/courses/:id/summary/export', auth, teacherOnly, async (req, res) => {
  await sendCourseSummary(res, courseAccess(req.params.id, req.user))
})

export default router
