import { assert, mergeAbsenceMarks, test } from './summary-stats-test-fixtures.js'

test('缺勤记0 分按个人与小组两种主体分别合并，命中行覆盖为0分', () => {
  const rows = [
    { id: 1, student_id: 10, status: 'graded', score: 88 },
    { id: 2, student_id: 11, status: 'submitted', score: null },
    { id: 3, assignment_group_id: 7, status: 'submitted', score: null },
    { id: 4, assignment_group_id: 8, status: 'submitted', score: null },
  ]
  const merged = mergeAbsenceMarks(rows, [
    { student_id: 11, assignment_group_id: null, graded_at: '2026-05-01 09:00:00' },
    { student_id: null, assignment_group_id: 7, graded_at: '2026-05-01 10:00:00' },
  ])

  assert.deepEqual(
    merged.map((row) => row.absence_graded === true),
    [false, true, true, false],
  )
  assert.equal(merged[1].score, 0)
  assert.equal(merged[1].graded_at, '2026-05-01 09:00:00')
  assert.equal(merged[2].score, 0)
  assert.equal(merged[2].graded_at, '2026-05-01 10:00:00')
  // 未命中的行保持原对象不变，不被复制污染。
  assert.equal(merged[0].score, 88)
  assert.equal(merged[3].score, null)
  // 原入参不被就地修改。
  assert.equal(rows[1].score, null)
})
