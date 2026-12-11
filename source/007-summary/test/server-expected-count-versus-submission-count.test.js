import { assert, summarizeRows, test } from './summary-stats-test-fixtures.js'

test('统计口径区分应交人数与提交计数，并排除测试账号', () => {
  const rows = [
    { id: 1, student_id: 1, status: 'graded', is_late: 0, preview_count: 1 },
    { id: 2, student_id: 2, status: 'submitted', is_late: 1, preview_count: 0 },
    { id: null, student_id: 3, status: null, is_late: 0, preview_count: 0 },
    { id: 9, student_id: 9, status: 'returned', is_late: 0, preview_count: 0 },
  ]
  const { counts, stats } = summarizeRows(rows, {})

  assert.equal(counts.all, 4)
  assert.equal(counts.unsubmitted, 1)
  assert.equal(counts.submitted, 1)
  assert.equal(counts.late, 1)
  assert.equal(counts.returned, 1)
  assert.equal(counts.graded, 1)
  assert.equal(counts.missingPreview, 2)
  // 四行均非测试账号：应交 4 人；有提交记录（已批改/待批改/已退回）3 人、未交 1 人；
  // 其中处于"已批改"状态的 1 人。注意 stats.submitted 统计的是有提交记录的行，
  // 与counts.submitted（仅status='submitted'）口径不同。
  assert.equal(stats.all, 4)
  assert.equal(stats.submitted, 3)
  assert.equal(stats.unsubmitted, 1)
  assert.equal(stats.graded, 1)
})
