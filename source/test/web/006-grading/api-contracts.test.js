import test from 'node:test'
import assert from 'node:assert/strict'
import { validateCourseSummary, validateGradeResult, validateSingleReturnResult } from '../../../web/src/modules/grading/contracts.js'
import { checkPage, checkPolicy } from '../../../web/src/modules/submissions/responseChecks.js'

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

test('single return operation requires exactly one explicit boolean business result', () => {
  for (const results of [[], [{ success: 'false' }], [{ success: true }, { success: false }]])
    assert.throws(() => validateSingleReturnResult({ results }), /返回格式异常/)
  assert.throws(
    () => validateSingleReturnResult({ results: [{ success: false, message: '提交已更新' }] }),
    /提交已更新/,
  )
  assert.equal(validateSingleReturnResult({ results: [{ success: true }] }).success, true)
})

test('student page and policy reject ambiguous permissions instead of enabling submission', () => {
  const page = { assignment: { id: 1 }, context: { can_submit: false }, submission: null }
  assert.equal(checkPage(page), page)
  page.context.can_submit = 'false'
  assert.throws(() => checkPage(page), /返回格式异常/)
  assert.throws(() => checkPolicy({ can_submit: true, is_late: 0 }), /返回格式异常/)
  assert.equal(checkPolicy({ can_submit: true, is_late: false }).can_submit, true)
})

test('single grade accepts a flat successful result with a submission ID', () => {
  assert.throws(() => validateGradeResult({ results: [{ success: true }] }), /返回格式异常/)
  assert.throws(() => validateGradeResult({ success: true }), /返回格式异常/)
  assert.equal(validateGradeResult({ id: 10, success: true }).id, 10)
})
