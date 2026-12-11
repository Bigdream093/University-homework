import assert from 'node:assert/strict'
import test from 'node:test'
import { validateGradeResult, validateSingleReturnResult } from '../web/contracts.js'

test('single grade accepts a flat successful result with a submission ID', () => {
  assert.throws(() => validateGradeResult({ results: [{ success: true }] }), /返回格式异常/)
  assert.throws(() => validateGradeResult({ success: true }), /返回格式异常/)
  assert.equal(validateGradeResult({ id: 10, success: true }).id, 10)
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
