import {
  assert,
  assignment,
  call,
  fixture,
  submissionAction,
  test,
} from './_support/unified-workflows.js'

test('退回原因显示在本人课程作业卡片，其他学生不能串读', async () => {
  const { c } = await fixture()
  const a = await assignment(c)
  const saved = await call('alice', 'post', `/assignments/${a.id}/submit`, { content: '答案' }, 201)
  await submissionAction('teacher', 'return', a.id, saved.api_base, {
    returned_reason: '请补充设计依据',
  })
  const own = await call('alice', 'get', `/courses/${c.id}/assignments`)
  const other = await call('bob', 'get', `/courses/${c.id}/assignments`)
  assert.equal(own.find((row) => row.id === a.id).returned_reason, '请补充设计依据')
  assert.ok(!JSON.stringify(other).includes('请补充设计依据'))
})
