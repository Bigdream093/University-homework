import {
  app,
  assert,
  assignment,
  call,
  db,
  fixture,
  login,
  request,
  serializeRequiredAnswers,
  serializeRequiredQuestions,
  submissionAction,
  test,
} from './_support/unified-workflows.js'

test('多道必答题目逐题校验，保存规范快照，修改发布后的规范不要求已有提交重交', async () => {
  const { c } = await fixture()
  const prompts = [
    { id: 'time', title: '总用时？', guidance: '请按小时填写。' },
    { id: 'method', title: '用了什么方法？', guidance: '列出步骤。' },
  ]
  const required = serializeRequiredQuestions(prompts)
  const a = await assignment(c, { required_answer: required })
  const missing = serializeRequiredAnswers(required, { time: '2小时' })
  await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/submit',
    { content: missing, answer_question: required, base_version: 0 },
    400,
  )
  await call(
    'alice',
    'post',
    '/upload-sessions',
    {
      kind: 'submission',
      assignment_id: a.id,
      base_version: 0,
      metadata: { content: missing, answer_question: required },
      files: [],
    },
    400,
  )
  await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/submit',
    {
      content: '任意非空文字不能绕过逐题校验',
      answer_question: required,
      base_version: 0,
    },
    400,
  )
  const content = serializeRequiredAnswers(required, {
    time: '2小时',
    method: '先分析，再绘图。',
  })
  const first = await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/submit',
    { content, answer_question: required, base_version: 0 },
    201,
  )
  const downloaded = await request(app)
    .get('/api' + first.api_base + '/file')
    .set('Authorization', 'Bearer ' + (await login('teacher')))
  assert.equal(downloaded.status, 200, downloaded.text)
  assert.match(downloaded.text, /请按小时填写。/)
  assert.match(downloaded.text, /先分析，再绘图。/)
  assert.doesNotMatch(downloaded.text, /required-answers|"version"/)
  await submissionAction('teacher', 'grade', a.id, first.api_base, {
    score: 90,
    comment: '完成',
  })
  const updatedRequired = serializeRequiredQuestions(
    prompts.map((prompt) => ({
      ...prompt,
      guidance: prompt.guidance + '更新后的说明。',
    })),
  )
  await call('teacher', 'put', '/assignments/' + a.id, {
    required_answer: updatedRequired,
  })
  const saved = await call('alice', 'get', '/assignments/' + a.id + '/my-submission')
  assert.equal(saved.status, 'graded')
  assert.equal(db.prepare('SELECT score FROM submissions WHERE id=?').get(first.id).score, 90)
  assert.equal(saved.submit_count, 1)
  const history = await call('alice', 'get', first.api_base + '/history')
  assert.equal(history[0].answer_question, required)
  assert.equal(history[0].content, content)
  const receipts = await call('alice', 'get', first.api_base + '/receipts')
  assert.equal(receipts[0].snapshot.answer_question, required)
  await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/submit',
    { content, answer_question: required, base_version: 1 },
    409,
  )
})
