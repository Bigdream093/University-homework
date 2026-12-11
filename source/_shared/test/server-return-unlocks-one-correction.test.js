import {
  app,
  assert,
  assignment,
  call,
  fixture,
  login,
  request,
  submissionAction,
  submit,
  test,
} from './_support/unified-workflows.js'

test('退回只解锁一次更正提交，更正次数与自行重交额度分开', async () => {
  const { c } = await fixture(),
    a = await assignment(c, { allow_resubmit_count: 0 })
  const first = await submit('alice', a, 'return-first')
  assert.equal(first.status, 201, first.text)
  assert.equal(first.body.submit_count, 1)
  assert.equal(first.body.resubmit_count, 0)
  const voluntary = await submit('alice', a, 'return-voluntary', '答案', 1)
  assert.equal(voluntary.status, 400, voluntary.text)
  await submissionAction('teacher', 'return', a.id, first.body.api_base, {
    returned_reason: '请修改后重新提交',
  })
  const second = await submit('alice', a, 'return-second', '答案', 1)
  assert.equal(second.status, 201, second.text)
  assert.equal(second.body.status, 'submitted')
  assert.equal(second.body.submit_count, 2)
  assert.equal(second.body.resubmit_count, 0)
  const third = await submit('alice', a, 'return-third', '答案', 2)
  assert.equal(third.status, 400, third.text)
  assert.match(third.text, /允许自行重交次数/)
  await submissionAction('teacher', 'return', a.id, second.body.api_base, {
    returned_reason: '仍需补充，请再次修改',
  })
  const correctedAgain = await submit('alice', a, 'return-third-after-new-return', '再次修改', 2)
  assert.equal(correctedAgain.status, 201, correctedAgain.text)
  assert.equal(correctedAgain.body.submit_count, 3)
  assert.equal(correctedAgain.body.resubmit_count, 0)
  // 断点下载完成登记：同一编号只计一次
  const materialCreate = await request(app)
    .post('/api/courses/' + c.id + '/materials')
    .set('Authorization', 'Bearer ' + (await login('teacher')))
    .set('Idempotency-Key', 'material-dl-key')
    .field('title', '测试资料')
    .attach('file', Buffer.from('内容'), { filename: 'notes.txt' })
  assert.equal(materialCreate.status, 201, materialCreate.text)
  const material = materialCreate.body
  const firstCount = await call(
    'alice',
    'post',
    '/materials/' + material.id + '/download-completed',
    { download_id: 'download-abc-123456789' },
  )
  assert.equal(firstCount.counted, true)
  const secondCount = await call(
    'alice',
    'post',
    '/materials/' + material.id + '/download-completed',
    { download_id: 'download-abc-123456789' },
  )
  assert.equal(secondCount.counted, false)
  const list = await call('teacher', 'get', '/materials/' + material.id + '/downloads')
  assert.equal(list.length, 1)
  assert.equal(list[0].download_count, 1)
})
