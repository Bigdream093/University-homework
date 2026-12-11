import assert from 'node:assert/strict'
import test from 'node:test'
import { validateCourseSummary } from '../../006-grading/web/contracts.js'

test('summary distinguishes a zero grade, absent submission and a malformed graded score', () => {
  const data = {
    config: {},
    assignments: [{ id: 1, total_score: '100' }],
    students: [
      {
        id: 1,
        cells: {
          1: { status: 'graded', score: 0 },
          2: null,
          3: { status: 'not_assigned', not_assigned: true },
          4: { status: 'missing', assignment_group_id: 2 },
        },
      },
    ],
  }
  assert.equal(validateCourseSummary(data), data)
  for (const score of [null, '', false, 'NaN', Infinity, -1]) {
    data.students[0].cells[1].score = score
    assert.throws(() => validateCourseSummary(data), /成绩汇总返回格式异常/)
  }
  assert.throws(() => validateCourseSummary({}), /返回格式异常/)
})
