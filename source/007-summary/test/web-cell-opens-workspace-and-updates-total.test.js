import {
  assert,
  button,
  click,
  input,
  nodes,
  openSummaryWorkspace,
  settle,
  summary,
  test,
  textOf,
} from '../../_shared/test/_support/business-interactions.js'

test('汇总页：从成绩单元打开批改工作区，保存后即时更新总分', async () => {
  const view = await summary()
  assert.equal(textOf(nodes(view.root, 'b').find((n) => n.props.class === 'total')), '86.0')
  await openSummaryWorkspace(view)
  assert.deepEqual(
    view.requests.find((request) => /\/students\/2\/submissions$/.test(request.url)).params,
    { assignment_id: 1 },
    '仅请求当前作业的提交详情',
  )
  await click(button(view, '修改评分'))
  await input(
    nodes(view.root, 'el-input-number').find((node) => node.props.modelValue === 80),
    100,
  )
  await click(button(view, '保存评分'))
  await settle()
  assert.deepEqual(view.requests.find((r) => r.url.endsWith('/grade')).body, {
    score: 100,
    comment: '',
    id: 10,
    kind: 'individual',
    expected_status: 'graded',
    expected_grade_version: 3,
    expected_submit_count: 1,
  })
  assert.equal(textOf(nodes(view.root, 'b').find((n) => n.props.class === 'total')), '94.0')
})
