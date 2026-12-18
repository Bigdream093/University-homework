import {
  assert,
  button,
  click,
  failure,
  input,
  nodes,
  student,
  test,
} from './_support/business-interactions.js'

test('提交页：409冲突不自动重发，保留答案并提供刷新入口', async () => {
  const view = await student({
    run: async () => {
      const error = failure('提交内容已变化', 409)
      error.response.data.code = 'SUBMISSION_VERSION_CONFLICT'
      throw error
    },
  })
  await input(nodes(view.root, 'el-input')[0], '保留的答案')
  await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
  await click(button(view, '确认提交'))
  assert.equal(view.calls.length, 1)
  assert.ok(
    nodes(view.root, 'el-alert').some((n) => String(n.props.title).includes('提交状态冲突')),
  )
  await click(button(view, '获取最新状态'))
  assert.equal(nodes(view.root, 'el-input')[0].props.modelValue, '保留的答案')
  assert.equal(view.calls.length, 1)
})
