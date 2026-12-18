import {
  assert,
  button,
  click,
  input,
  nodes,
  summary,
  test,
} from '../../_shared/test/_support/business-interactions.js'

test('汇总页：配置保存失败阻止导出，保留修改并恢复按钮', async () => {
  const view = await summary({ reject: true })
  await input(nodes(view.root, 'el-input-number')[0], 50)
  await click(button(view, '占比设置'))
  await click(button(view, '平均分配'))
  await click(button(view, '返回核对'))
  await click(button(view, '导出成绩表'))
  assert.equal(view.downloads.length, 0)
  assert.ok(!view.requests.some((r) => r.url.endsWith('/downloads/ticket')))
  assert.equal(button(view, '保存设置').props.disabled, false)
  assert.equal(button(view, '保存设置').props.loading, false)
  assert.match(view.messages.at(-1).text, /配置保存失败/)
})

test('汇总页：设置已保存但刷新失败时，不误报为保存失败', async () => {
  const view = await summary({ failRefresh: true })
  try {
    await input(nodes(view.root, 'el-input-number')[0], 50)
    await click(button(view, '占比设置'))
    await click(button(view, '平均分配'))
    await click(button(view, '返回核对'))
    await click(button(view, '保存设置'))
    assert.equal(view.requests.filter((r) => r.url.endsWith('/grade-config')).length, 1)
    assert.equal(view.messages.at(-1).text, '成绩设置已保存，但成绩表刷新失败')
    assert.equal(view.messages.at(-1).level, 'warning')
    assert.equal(button(view, '重新加载').props.disabled, undefined)
  } finally {
    view.dispose()
  }
})
