import { Router } from 'express'
import multer from 'multer'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { allowMultipartBody } from '../../_shared/server/shared/base/requestBody.js'
import { teacherOnly } from '../../_shared/server/shared/base/roles.js'
import { courseAccess } from '../../_shared/server/shared/business/access.js'
import { courseSummary, saveGradeConfig, previewCourseGrades } from './summaryService.js'
import {
  createWorkbook,
  sendWorkbook,
  styledWorksheet,
} from '../../_shared/server/shared/files/workbook.js'

import { gradedScore } from '../../_shared/server/shared/business/gradeRules.js'
import { round1 } from '../../_shared/server/shared/base/numbers.js'
import {
  applyGradeImport,
  GRADE_FILE_MAX_BYTES,
  gradeImportFile,
  previewGradeImport,
  sendGradeImportTemplate,
} from './gradeImport.js'

const router = Router()
export const gradeImportRoutes = Router()
const receiveGradeWorkbook = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: GRADE_FILE_MAX_BYTES, files: 1, fields: 1, fieldSize: 256 },
}).single('file')

function verifyWritableCourse(req, _res, next) {
  req.gradeImportCourse = courseAccess(req.params.id, req.user, { write: true })
  next()
}

router.get('/courses/:id/summary/import-template', auth, teacherOnly, (req, res) => {
  const course = courseAccess(req.params.id, req.user, { write: true })
  res.set('Cache-Control', 'no-store')
  return sendGradeImportTemplate(res, course)
})

gradeImportRoutes.post(
  '/courses/:id/summary/import-preview',
  allowMultipartBody,
  auth,
  teacherOnly,
  verifyWritableCourse,
  receiveGradeWorkbook,
  async (req, res) => {
    const result = await previewGradeImport(
      req.gradeImportCourse,
      req.user,
      gradeImportFile(req.file),
    )
    res.set('Cache-Control', 'no-store').json(result)
  },
)

gradeImportRoutes.post(
  '/courses/:id/summary/import',
  allowMultipartBody,
  auth,
  teacherOnly,
  verifyWritableCourse,
  receiveGradeWorkbook,
  async (req, res) => {
    const result = await applyGradeImport(
      req.gradeImportCourse,
      req.user,
      gradeImportFile(req.file),
      req.body?.previewToken,
    )
    res.set('Cache-Control', 'no-store').json(result)
  },
)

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
export async function sendCourseSummary(res, course, detailOnly = false) {
  const summary = courseSummary(course, { includePreviews: false })
  const workbook = createWorkbook()
  // Older clients can still request the standalone detail sheet.
  if (!detailOnly) addGradeSheet(workbook, course, summary, false)
  addGradeSheet(workbook, course, summary, true)
  await sendWorkbook(
    res,
    workbook,
    course.name + (detailOnly ? '-成绩明细.xlsx' : '-成绩汇总.xlsx'),
  )
}

function addGradeSheet(workbook, course, { students, assignments }, detail) {
  const columns = detail
    ? assignments.filter(
        (a) =>
          !a.is_final &&
          ['published', 'closed'].includes(a.status) &&
          course.daily_ratio > 0 &&
          a.grade_weight > 0,
      )
    : []
  const title = detail ? '成绩明细' : '成绩汇总'
  const sheet = styledWorksheet(workbook, title, [
    { header: '姓名', key: 'name', width: 14 },
    { header: '学号', key: 'username', width: 20 },
    ...columns.map((a) => ({
      header: a.title + '（' + a.grade_weight + '%）',
      key: 'a' + a.id,
      width: 24,
    })),
    { header: '平时成绩', key: 'daily', width: 18 },
    { header: '期末成绩', key: 'final', width: 12 },
    { header: '最终成绩', key: 'total', width: 12 },
  ])
  const finalAssignment = assignments.find((assignment) => assignment.is_final)
  if (detail && finalAssignment)
    sheet.getCell(1, columns.length + 4).note =
      '期末作业：' + finalAssignment.title + '（占比 ' + course.final_ratio + '%，折算为百分制）'
  for (const student of students) {
    const row = sheet.addRow({
      name: student.name,
      username: student.username,
      daily: student.scores.daily_score,
      final: student.scores.final_score ?? '—',
      total: student.scores.total_score ?? '—',
    })
    for (const a of columns) {
      const score = gradedScore(student.cells[a.id], a.total_score)
      row.getCell('a' + a.id).value = score === null ? '—' : round1(score)
    }
    if (detail)
      row.eachCell((cell, i) => {
        if (i > 2) cell.numFmt = '0.0'
      })
    if (student.scores.daily_provisional) {
      const cell = row.getCell('daily')
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } }
      cell.note = '暂算平时成绩，仅按已定分的作业计算。请核对未定分作业及成绩权重。'
      cell.numFmt = '0.0"（暂算）"'
    }
  }
}

router.get('/courses/:id/summary/export', auth, teacherOnly, async (req, res) => {
  await sendCourseSummary(res, courseAccess(req.params.id, req.user), req.query.detail === '1')
})

export default router
