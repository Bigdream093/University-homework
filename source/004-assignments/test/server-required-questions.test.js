import test from 'node:test'
import assert from 'node:assert/strict'
import {
  questionDefinitionError,
  serializeRequiredQuestions,
} from '../../_shared/server/shared/business/submissions/requiredAnswers.js'

test('required question maximum must be between 1 and 5000 characters', () => {
  const defaults = serializeRequiredQuestions([{ id: 'q1', title: '回答', guidance: '请作答' }])
  assert.equal(JSON.parse(defaults).questions[0].maxChars, 5000)
  assert.equal(questionDefinitionError(defaults), '')

  for (const maxChars of [0, 5001, 1.5, '10']) {
    const questions = JSON.stringify({
      kind: 'required-questions',
      version: 1,
      questions: [{ id: 'q1', title: '回答', guidance: '请作答', maxChars }],
    })
    assert.match(questionDefinitionError(questions), /最多字符数须设置为1至5000字/)
  }
})
