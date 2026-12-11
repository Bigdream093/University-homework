import { assert, summarizeRows, test } from './summary-stats-test-fixtures.js'

test('测试账号不计入应交人数，但仍可出现在筛选计数中', () => {
  const rows = [
    { id: 1, student_id: 1, status: 'submitted', is_late: 0, preview_count: 1 },
    {
      id: 2,
      student_id: 99,
      status: 'submitted',
      is_late: 0,
      preview_count: 1,
      is_test_student: true,
    },
  ]
  const { counts, stats } = summarizeRows(rows, {})

  assert.equal(counts.all, 2)
  assert.equal(stats.all, 1)
  assert.equal(stats.submitted, 1)
})
