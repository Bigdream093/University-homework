import {
  assert,
  button,
  input,
  nodes,
  openSummaryWorkspace,
  summary,
  test,
  textOf,
} from './_support/business-interactions.js'

test('汇总页：只读禁止改分和设置，搜索正常', async () => {
  const view = await summary({ readonly: true })
  assert.equal(button(view, '占比设置').props.disabled, true)
  await openSummaryWorkspace(view)
  assert.equal(
    nodes(view.root, 'el-button').some((node) => textOf(node).trim() === '修改评分'),
    false,
  )
  assert.match(textOf(view.root), /只读/)
  await input(nodes(view.root, 'el-input')[0], '不存在')
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(nodes(view.root, 'el-table')[0].props.data.length, 0)
})
