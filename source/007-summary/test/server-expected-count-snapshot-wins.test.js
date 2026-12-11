import { assert, summarizeRows, test } from './summary-stats-test-fixtures.js'

test('作业记录了应交人数快照时，统计以其为准', () => {
  const rows = [{ id: null, student_id: 1, status: null, is_late: 0, preview_count: 0 }]
  const { stats } = summarizeRows(rows, { unsubmitted_expected_count: 45 })

  assert.equal(stats.all, 45)
})
