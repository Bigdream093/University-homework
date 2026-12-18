import { Router } from 'express'
import { db } from '../../_app/server/src/database/db.js'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { teacherOnly } from '../../_shared/server/shared/base/roles.js'
import {
  assignmentAccess,
  courseAccess,
  fail,
  idValue,
} from '../../_shared/server/shared/business/access.js'
import {
  submissionAccess,
  listAbsenceMarks,
  listAssignmentRows,
  listStudentRows,
} from '../../_shared/server/shared/business/submissions/submissionQueries.js'
import { LIMITS, boundedInt } from '../../_shared/server/shared/base/limits.js'
import { mergeAbsenceMarks, summarizeRows } from '../../007-summary/server/stats.js'
import { applyReview, batchErrorText, parseTarget } from './gradingService.js'
import { isRegularStudentSql } from '../../_shared/server/shared/business/memberRules.js'
import { createWorkbook, sendWorkbook, styledWorksheet } from '../../_shared/server/shared/files/workbook.js'
const router = Router()
export async function sendExcellentList(res, assignment) {
  const workbook = createWorkbook()
  const sheet = styledWorksheet(workbook, '优秀作业', [
    { header: '学号', key: 'username', width: 20 },
    { header: '姓名', key: 'name', width: 18 },
    { header: '小组', key: 'group', width: 24 },
    { header: '源文件', key: 'file', width: 42 },
  ])
  for (const row of listAssignmentRows(assignment)) {
    if (!row.excellent) continue
    for (const member of row.members || [row])
      sheet.addRow({
        username: member.username,
        name: member.name,
        group: row.members ? row.name : '',
        file: row.display_file_name || row.file_name,
      })
  }
  await sendWorkbook(res, workbook, assignment.title + '-优秀作业名单.xlsx')
}

router.get('/assignments/:id/excellent-list', auth, teacherOnly, (req, res) =>
  sendExcellentList(res, assignmentAccess(req.params.id, req.user)),
)

router.put('/assignments/:id/excellent', auth, teacherOnly, (req, res) => {
  const a = assignmentAccess(req.params.id, req.user, { write: true })
  const item = req.body
  const group = a.work_mode === 'group'
  if (typeof item.excellent !== 'boolean' || item.kind !== (group ? 'group' : 'individual'))
    fail(400, '优秀标记参数无效')
  const { row, table } = submissionAccess(idValue(item.id), req.user, group, true)
  if (row.assignment_id !== a.id) fail(400, '提交记录不属于当前作业')
  const changed = db
    .prepare(
      `UPDATE ${table} SET excellent=? WHERE id=? AND submit_count=? AND excellent=? AND status<>'returned'`,
    )
    .run(
      Number(item.excellent),
      row.id,
      idValue(item.expected_submit_count),
      Number(!item.excellent),
    )
  if (!changed.changes) fail(409, '提交记录或优秀标记已变化，请刷新后重试')
  res.json({ excellent: Number(item.excellent) })
})

router.get('/assignments/:id/submissions', auth, teacherOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user),
    allRows = mergeAbsenceMarks(
      listAssignmentRows(assignment),
      assignment.counts_toward_grade ? listAbsenceMarks(assignment.id) : [],
    ),
    summary = summarizeRows(allRows, assignment)
  let rows = allRows,
    keyword = String(req.query.keyword || '').toLowerCase()
  if (keyword)
    rows = rows.filter((row) =>
      [
        row.name,
        row.username,
        ...(row.members || []).flatMap((member) => [member.name, member.username]),
      ]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
    )
  const statusFilter = req.query.status
  const lateOnly = statusFilter === 'late' || req.query.late === '1' || req.query.late === 'true'
  summary.counts.excellent = allRows.filter((r) => r.excellent).length
  if (statusFilter === 'excellent') rows = rows.filter((r) => r.id && r.excellent)
  else if (statusFilter === 'all') rows = rows.filter((r) => r.id)
  else if (statusFilter === 'unsubmitted') rows = rows.filter((row) => !row.id)
  else if (statusFilter === 'missingPreview')
    rows = rows.filter((row) => row.id && !(row.preview_count > 0))
  else if (statusFilter && statusFilter !== 'late')
    rows = rows.filter((row) => row.id && row.status === statusFilter)
  // 兼容旧客户端的 status=late，同时支持与批改状态组合筛选。
  if (lateOnly) rows = rows.filter((row) => row.id && row.is_late === 1)
  const page = boundedInt(req.query.page, 1, Number.MAX_SAFE_INTEGER),
    pageSize = boundedInt(req.query.page_size, LIMITS.defaultPageSize, LIMITS.maxPageSize)
  res.json({
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
    page,
    page_size: pageSize,
    counts: summary.counts,
    stats: summary.stats,
  })
})

const pendingReviewsSql = `
  SELECT pending.* FROM (
    SELECT s.id,'individual' kind,a.id assignment_id,a.title assignment_title,
      c.id course_id,c.name course_name,u.name,u.username,s.status,s.score,s.is_late,
      s.submitted_at,s.file_name,'' members,'/submissions/'||s.id api_base
    FROM submissions s JOIN assignments a ON a.id=s.assignment_id
    JOIN courses c ON c.id=a.course_id JOIN users u ON u.id=s.student_id
    WHERE c.teacher_id=? AND s.status='submitted' AND ${isRegularStudentSql('u.name')}
    UNION ALL
    SELECT s.id,'group' kind,a.id assignment_id,a.title assignment_title,
      c.id course_id,c.name course_name,g.name,g.name username,s.status,s.score,s.is_late,
      s.submitted_at,s.file_name,
      COALESCE((SELECT group_concat(m.name_snapshot||'（'||m.username_snapshot||'）','、')
        FROM assignment_group_members m WHERE m.assignment_group_id=g.id),'') members,
      '/group-submissions/'||s.id api_base
    FROM group_submissions s JOIN assignment_groups g ON g.id=s.assignment_group_id
    JOIN assignments a ON a.id=g.assignment_id JOIN courses c ON c.id=a.course_id
    WHERE c.teacher_id=? AND s.status='submitted'
      AND EXISTS (SELECT 1 FROM assignment_group_members m
        WHERE m.assignment_group_id=g.id AND ${isRegularStudentSql('m.name_snapshot')})
  ) pending
  WHERE (? IS NULL OR course_id=?)
    AND (?='' OR instr(lower(course_name||' '||assignment_title||' '||name||' '||username||' '||members),?)>0)
`

router.get('/teacher/pending-reviews', auth, teacherOnly, (req, res) => {
  const page = boundedInt(req.query.page, 1, Number.MAX_SAFE_INTEGER),
    pageSize = boundedInt(req.query.page_size, LIMITS.defaultPageSize, LIMITS.maxPageSize),
    rawCourseId = req.query.course_id,
    courseId = rawCourseId ? idValue(rawCourseId, '课程编号无效') : null,
    keyword = String(req.query.keyword || '')
      .trim()
      .toLowerCase()
  const params = [req.user.id, req.user.id, courseId, courseId, keyword, keyword]
  const total = db.prepare(`SELECT count(*) total FROM (${pendingReviewsSql})`).get(...params).total
  const rows = db
    .prepare(`${pendingReviewsSql} ORDER BY submitted_at ASC,assignment_id,id LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize)
  res.json({ rows, total, page, page_size: pageSize })
})

router.post('/assignments/:id/grade', auth, teacherOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user, { write: true })
  const item = req.body ?? {}
  const identity = parseTarget(item)
  if (!identity.id || item.items !== undefined) fail(400, '请指定一条已提交的记录')
  const message = db.transaction(() =>
    applyReview(assignment, req.user, item, identity, 'grade', item),
  )()
  res.json({ ...identity, success: true, message })
})

router.post('/assignments/:id/absence-zero', auth, teacherOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user, { write: true })
  const item = req.body ?? {}
  const identity = parseTarget(item)
  if (identity.id || item.items !== undefined) fail(400, '请指定一条未交记录')
  const message = db.transaction(() =>
    applyReview(assignment, req.user, item, identity, 'grade', { score: 0 }),
  )()
  res.json({ ...identity, success: true, message })
})

router.post('/assignments/:id/batch-return', auth, teacherOnly, (req, res) => {
  const assignment = assignmentAccess(req.params.id, req.user, { write: true }),
    items = req.body?.items
  if (!Array.isArray(items) || !items.length || items.length > LIMITS.batchItems)
    return res.status(400).json({ message: `请选择 1 到 ${LIMITS.batchItems} 条记录` })
  const parsedItems = items.map((item) => {
    const value = item || {}
    return { item: value, identity: parseTarget(value) }
  })
  const keys = parsedItems.map(({ identity }) => JSON.stringify(identity))
  if (new Set(keys).size !== keys.length)
    return res.status(400).json({ message: '选择记录重复，请刷新后重试' })
  const results = parsedItems.map(({ item, identity }) => {
    try {
      const message = db.transaction(() =>
        applyReview(assignment, req.user, item, identity, 'return', req.body),
      )()
      return { ...identity, success: true, message }
    } catch (error) {
      return {
        ...identity,
        success: false,
        message: batchErrorText(error),
      }
    }
  })
  res.json({
    results,
    success_count: results.filter((result) => result.success).length,
    failure_count: results.filter((result) => !result.success).length,
  })
})
router.get('/courses/:id/students/:sid/submissions', auth, teacherOnly, (req, res) => {
  const course = courseAccess(req.params.id, req.user),
    studentId = idValue(req.params.sid)
  const assignmentId =
    req.query.assignment_id === undefined ? null : idValue(req.query.assignment_id)
  res.json(listStudentRows(course.id, studentId, assignmentId))
})
export default router
