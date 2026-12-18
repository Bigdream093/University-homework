import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { config } from '../../_app/server/src/config.js'
import { db } from '../../_app/server/src/database/db.js'
import { applyReview } from '../../006-grading/server/gradingService.js'
import { courseAccess, fail } from '../../_shared/server/shared/business/access.js'
import { parseGradeScore } from '../../_shared/server/shared/business/gradeRules.js'
import {
  createWorkbook,
  sendWorkbook,
  styledWorksheet,
} from '../../_shared/server/shared/files/workbook.js'

export const GRADE_FILE_MAX_BYTES = 5 * 1024 * 1024
const maxStudents = 2000
const maxAssignments = 120
const maxEntries = 5000
const maxErrors = 100
const tokenLifetimeMs = 10 * 60 * 1000
const sheetName = '成绩导入'
const format = 'course-assistant-grade-v1'

const assignmentList = (courseId) =>
  db
    .prepare(
      "SELECT * FROM assignments WHERE course_id=? AND counts_toward_grade=1 AND status IN ('published','closed') ORDER BY sort_order,id",
    )
    .all(courseId)

const studentList = (courseId) =>
  db
    .prepare(
      "SELECT u.id,u.username,u.name FROM course_students cs JOIN users u ON u.id=cs.student_id WHERE cs.course_id=? AND u.role='student' ORDER BY COALESCE(cs.sort_order,cs.id),cs.id",
    )
    .all(courseId)

function courseMarker(courseId) {
  return 'course:' + courseId
}

export async function sendGradeImportTemplate(res, course) {
  const assignments = assignmentList(course.id)
  const students = studentList(course.id)
  if (!assignments.length) fail(409, '没有已发布且参与评分的作业')
  if (assignments.length > maxAssignments || students.length > maxStudents)
    fail(409, '课程名单或作业数量超出导入模板上限')

  const workbook = createWorkbook()
  const sheet = styledWorksheet(workbook, sheetName, [
    { header: '学号', key: 'username', width: 20 },
    { header: '姓名', key: 'name', width: 20 },
    ...assignments.map((a) => ({
      header: a.title + '（满分 ' + a.total_score + '）',
      key: 'a' + a.id,
      width: 24,
    })),
  ])
  sheet.addRow([format, courseMarker(course.id), ...assignments.map((a) => a.id)]).hidden = true
  for (const student of students) sheet.addRow({ username: student.username, name: student.name })
  sheet.getColumn('username').numFmt = '@'
  sheet.getCell('A1').note = '请勿修改学号和表头。按作业满分填原始分，空白不改，数字 0 记为零分。'
  await sendWorkbook(res, workbook, course.name + '-成绩导入模板.xlsx')
}

export function gradeImportFile(file) {
  if (!file || !/\.xlsx$/i.test(file.originalname)) fail(400, '请选择有效的 .xlsx 成绩导入模板')
  return file.buffer
}

async function loadImportWorkbook(buffer) {
  const workbook = createWorkbook()
  try {
    await workbook.xlsx.load(buffer)
  } catch {
    fail(400, '无法读取 Excel，请上传有效的 .xlsx 文件')
  }
  return workbook.getWorksheet(sheetName)
}

function rowsFromSheet(sheet, courseId) {
  if (
    !sheet ||
    sheet.getCell('A1').value !== '学号' ||
    sheet.getCell('B1').value !== '姓名' ||
    sheet.getCell('A2').value !== format ||
    sheet.getCell('B2').value !== courseMarker(courseId)
  )
    fail(400, '请使用本课程下载的成绩导入模板')
  if (sheet.rowCount > maxStudents + 2 || sheet.columnCount > maxAssignments + 2)
    fail(400, '成绩表超出允许的学生行数或作业列数')

  const ids = []
  const seen = new Set()
  for (let col = 3; col <= sheet.columnCount; col++) {
    const id = sheet.getRow(2).getCell(col).value
    if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) fail(400, '模板作业列标识无效或重复')
    seen.add(id)
    ids.push(id)
  }
  if (!ids.length) fail(400, '成绩表中缺少作业列')
  let entryCount = 0
  const rows = []
  for (let number = 3; number <= sheet.rowCount; number++) {
    const row = sheet.getRow(number)
    const scores = ids.flatMap((id, index) => {
      const value = row.getCell(index + 3).value
      return value == null || (typeof value === 'string' && !value.trim()) ? [] : [[id, value]]
    })
    if (!scores.length) continue
    entryCount += scores.length
    if (entryCount > maxEntries) fail(400, '一次最多导入 5000 个成绩单元格')
    const username = row.getCell(1).value
    rows.push({
      number,
      username: typeof username === 'string' ? username.trim() : '',
      scores,
    })
  }
  return { ids, rows }
}

function planChanges(course, { ids, rows }) {
  const assignments = new Map(assignmentList(course.id).map((a) => [a.id, a]))
  const students = new Map(studentList(course.id).map((student) => [student.username, student]))
  const errors = []
  const report = (row, reason) => {
    if (errors.length < maxErrors) errors.push({ row, reason })
    else if (errors.length === maxErrors) errors.push({ row, reason: '仍有其他错误，请分批修正' })
  }
  for (const id of ids)
    if (!assignments.has(id)) report(2, '作业编号 ' + id + ' 已不可评分，请重新下载模板')
  if (errors.length) return { writes: [], errors }

  const individualSubmission = db.prepare(
    'SELECT id,status,submit_count,grade_version,score,comment FROM submissions WHERE assignment_id=? AND student_id=?',
  )
  const groupSubmission = db.prepare(
    'SELECT s.id,s.status,s.submit_count,s.grade_version,s.score,s.comment FROM assignment_group_members m JOIN group_submissions s ON s.assignment_group_id=m.assignment_group_id WHERE m.assignment_id=? AND m.student_id=?',
  )
  const seen = new Set()
  const candidates = new Map()
  for (const { number, username, scores } of rows) {
    const student = students.get(username)
    if (!student) {
      report(number, '学号不存在于本课程；请保留模板中的文本学号')
      continue
    }
    if (seen.has(username)) {
      report(number, '学号重复：' + username)
      continue
    }
    seen.add(username)
    for (const [id, value] of scores) {
      const assignment = assignments.get(id)
      const issue = (reason) => report(number, '「' + assignment.title + '」：' + reason)
      const validNumber =
        typeof value === 'number' ||
        (typeof value === 'string' && /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()))
      const score = validNumber ? parseGradeScore(value, assignment.total_score) : null
      if (score === null) {
        issue('请输入 0 至 ' + assignment.total_score + ' 的原始分，不能使用公式')
        continue
      }
      const group = assignment.work_mode === 'group'
      const row = (group ? groupSubmission : individualSubmission).get(id, student.id)
      if (!row || !['submitted', 'graded'].includes(row.status)) {
        issue('没有可评分的提交，未提交或已退回的记录不可导入')
        continue
      }
      const kind = group ? 'group' : 'individual'
      const key = kind + ':' + row.id
      const existing = candidates.get(key)
      if (existing) {
        if (existing.score !== score) issue('同一小组分数冲突（另见第 ' + existing.number + ' 行）')
        continue
      }
      candidates.set(key, { kind, number, username, assignment, row, score })
    }
  }
  return {
    errors,
    writes: [...candidates.values()].filter(
      ({ row, score }) => row.status !== 'graded' || row.score !== score,
    ),
  }
}

function previewSignature(buffer, courseId, actorId, writes, expires) {
  const workbook = createHash('sha256').update(buffer).digest('hex')
  const revisions = writes.map(({ kind, assignment, row, score }) => [
    kind,
    assignment.id,
    assignment.total_score,
    row.id,
    row.status,
    row.submit_count,
    row.grade_version,
    row.score,
    row.comment,
    score,
  ])
  return createHmac('sha256', config.jwtSecret)
    .update(JSON.stringify([format, workbook, courseId, actorId, expires, revisions]))
    .digest()
}

export async function previewGradeImport(course, teacher, buffer) {
  const sheet = await loadImportWorkbook(buffer)
  const { writes, errors } = planChanges(
    courseAccess(course.id, teacher, { write: true }),
    rowsFromSheet(sheet, course.id),
  )
  const expires = Date.now() + tokenLifetimeMs
  const previewToken =
    errors.length || !writes.length
      ? null
      : expires +
        '.' +
        previewSignature(buffer, course.id, teacher.id, writes, expires).toString('hex')
  return {
    changes: writes.map(({ number, username, assignment, row, score }) => ({
      row: number,
      username,
      assignment: assignment.title,
      previousScore: row.status === 'graded' ? row.score : null,
      score,
    })),
    errors,
    previewToken,
  }
}

export async function applyGradeImport(course, teacher, buffer, token) {
  const match = typeof token === 'string' && /^(\d{13})\.([a-f0-9]{64})$/.exec(token)
  const expires = match && Number(match[1])
  if (!match || expires < Date.now()) fail(409, '导入预览无效或已过期，请重新预览')
  const parsed = rowsFromSheet(await loadImportWorkbook(buffer), course.id)
  return db
    .transaction(() => {
      const currentCourse = courseAccess(course.id, teacher, { write: true })
      const { writes, errors } = planChanges(currentCourse, parsed)
      const expected = previewSignature(buffer, course.id, teacher.id, writes, expires)
      if (
        errors.length ||
        !writes.length ||
        !timingSafeEqual(expected, Buffer.from(match[2], 'hex'))
      )
        fail(409, '成绩或文件已变化，请重新预览后再确认导入')
      for (const { kind, assignment, row, score } of writes) {
        const identity = { id: row.id, kind }
        applyReview(
          assignment,
          teacher,
          {
            expected_status: row.status,
            expected_submit_count: row.submit_count,
            expected_grade_version: row.grade_version,
          },
          identity,
          'grade',
          { score, comment: row.comment },
        )
      }
      return { updated: writes.length }
    })
    .immediate()
}
