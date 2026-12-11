import { LIMITS, assert, test } from './summary-stats-test-fixtures.js'

test('常量表覆盖各处曾内联的取值，且分页上下限成对声明', () => {
  assert.ok(LIMITS.defaultPageSize <= LIMITS.maxPageSize)
  assert.equal(LIMITS.materialTitle, 200)
  assert.equal(LIMITS.materialDescription, 20000)
  assert.equal(LIMITS.plainText, 20000)
  assert.equal(LIMITS.richText, 50000)
})
