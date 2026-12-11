import {
  assert,
  button,
  click,
  mountView,
  nodes,
  settle,
  summaryData,
  test,
  textOf,
} from '../../_shared/test/_support/business-interactions.js'

test('汇总页：异常响应显示重试，不能伪装成空名单；重试后恢复成绩', async () => {
  let broken = true
  const view = await mountView('source/007-summary/web/components/CourseSummary.vue', {
    props: { courseId: 1 },
    handler: async (config) => {
      if (config.url.endsWith('/summary')) return broken ? { students: [] } : summaryData()
      throw Error('Unexpected ' + config.url)
    },
  })
  assert.match(nodes(view.root, 'el-alert')[0].props.title, /成绩汇总返回格式异常/)
  assert.equal(nodes(view.root, 'b').filter((node) => node.props.class === 'total').length, 0)
  assert.equal(
    nodes(view.root, 'el-button').some((node) => textOf(node) === '导出成绩表'),
    false,
  )
  broken = false
  await click(button(view, '重新加载'))
  await settle()
  assert.equal(textOf(nodes(view.root, 'b').find((node) => node.props.class === 'total')), '86.0')
})
