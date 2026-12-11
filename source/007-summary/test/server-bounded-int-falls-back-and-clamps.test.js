import { assert, boundedInt, test } from './summary-stats-test-fixtures.js'

test('boundedInt 非法输入回退默认值，超出上限时截断', () => {
  assert.equal(boundedInt('12', 1, 200), 12)
  assert.equal(boundedInt(undefined, 50, 200), 50)
  assert.equal(boundedInt('abc', 50, 200), 50)
  assert.equal(boundedInt('0', 50, 200), 50)
  assert.equal(boundedInt('-3', 50, 200), 50)
  assert.equal(boundedInt('1.5', 50, 200), 50)
  assert.equal(boundedInt('9999', 50, 200), 200)
})
