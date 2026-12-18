import {
  assert,
  button,
  click,
  input,
  nodes,
  student,
  test,
  textOf,
} from './_support/business-interactions.js'

test('提交页：旧版单题仍显示原规范并提交普通文字答案', async () => {
  const view = await student({ a: { required_answer: '请填写总用时，单位为小时。' } })
  assert.match(textOf(view.root), /请填写总用时，单位为小时。/)
  assert.equal(nodes(view.root, 'el-input')[0].props.maxlength, 5000)
  await input(nodes(view.root, 'el-input')[0], '3小时')
  await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
  await click(button(view, '确认提交'))
  assert.equal(JSON.parse(view.calls[0].metadata.content).answers.legacy, '3小时')
})
