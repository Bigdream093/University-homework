import {
  assert,
  mountView,
  serializeRequiredAnswers,
  serializeRequiredQuestions,
  test,
  textOf,
} from './_support/business-interactions.js'

test('提交记录：按提交时的规范逐题显示答案，不展示序列化内容', async () => {
  const questions = serializeRequiredQuestions([
    { id: 'time', title: '总用时？', guidance: '请用小时回答。' },
  ])
  const content = serializeRequiredAnswers(questions, { time: '2小时' })
  const view = await mountView('source/_shared/web/shared/ui/content/RequiredAnswerContent.vue', {
    props: { questions: JSON.parse(questions).questions, values: { time: '2小时' }, content },
  })
  assert.match(textOf(view.root), /总用时？/)
  assert.match(textOf(view.root), /请用小时回答。/)
  assert.match(textOf(view.root), /2小时/)
  assert.doesNotMatch(textOf(view.root), /required-answers|"version"/)
})
