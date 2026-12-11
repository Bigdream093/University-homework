import {
  assert,
  button,
  click,
  input,
  nodes,
  student,
  test,
  textOf,
  waitFor,
} from './_support/business-interactions.js'

test('提交页：空答案阻止发送，成功显示回执并清除文字草稿', async () => {
  const view = await student()
  await click(button(view, '确认提交'))
  assert.equal(view.calls.length, 0)
  assert.match(view.messages.at(-1).text, /填写在线/)
  await input(nodes(view.root, 'el-input')[0], '我的答案')
  await waitFor(() => sessionStorage.values().includes('我的答案'), '文字草稿保存')
  await click(button(view, '确认提交'))
  assert.equal(view.calls[0].metadata.content, '我的答案')
  assert.equal(view.calls[0].baseVersion, 0)
  assert.match(textOf(view.root), /R-1/)
  assert.ok(!sessionStorage.values().includes('我的答案'))
})
