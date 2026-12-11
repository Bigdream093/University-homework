import { assert, parseGradeScore, test } from './grade-test-fixtures.js'

test('grading input validation shares an inclusive score range and rejects blanks', () => {
  assert.equal(parseGradeScore('0', 100), 0)
  assert.equal(parseGradeScore('87.5', 100), 87.5)
  assert.equal(parseGradeScore('100', 100), 100)
  assert.equal(parseGradeScore('', 100), null)
  assert.equal(parseGradeScore('100.1', 100), null)
  assert.equal(parseGradeScore('-0.1', 100), null)
  assert.equal(parseGradeScore('abc', 100), null)
  assert.equal(parseGradeScore('10', Number.NaN), null)
})
