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
  assert.equal(button(view, '确认提交').props.disabled, true)
  assert.equal(view.calls.length, 0)
  await input(nodes(view.root, 'el-input')[0], '我的答案')
  await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
  await waitFor(
    () => sessionStorage.values().some((value) => value.includes('我的答案')),
    '文字草稿保存',
  )
  await click(button(view, '确认提交'))
  assert.equal(JSON.parse(view.calls[0].metadata.content).answers.legacy, '我的答案')
  assert.equal(view.calls[0].baseVersion, 0)
  assert.match(textOf(view.root), /准时提交/)
  assert.ok(button(view, '查看提交历史'))
  assert.match(textOf(view.root), /提交回执：R-1/)
  assert.ok(!sessionStorage.values().some((value) => value.includes('我的答案')))
})
