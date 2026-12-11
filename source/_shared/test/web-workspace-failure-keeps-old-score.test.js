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
} from './_support/business-interactions.js'

test('汇总页：工作区评分失败保留原成绩，不错误更新总分', async () => {
  const view = await summary({ reject: true })
  await openSummaryWorkspace(view)
  await click(button(view, '修改评分'))
  await input(
    nodes(view.root, 'el-input-number').find((node) => node.props.modelValue === 80),
    100,
  )
  await click(button(view, '保存评分'))
  await settle()
  assert.equal(textOf(nodes(view.root, 'b').find((n) => n.props.class === 'total')), '86.0')
  assert.match(view.messages.at(-1).text, /评分保存失败/)
})
