import { assert, failure, mountView, nodes, test } from './_support/business-interactions.js'

for (const [name, path, props] of [
  ['提交页', 'source/005-submissions/web/StudentSubmit.vue', {}],
  ['批改页', 'source/006-grading/web/AssignmentSubmissions.vue', {}],
  ['汇总页', 'source/007-summary/web/components/CourseSummary.vue', { courseId: 1 }],
])
  test(name + '：加载失败显示错误且不发生渲染异常', async () => {
    const view = await mountView(path, {
      props,
      handler: async () => {
        throw failure('加载失败')
      },
    })
    if (path === 'source/005-submissions/web/StudentSubmit.vue') {
      const alert = nodes(view.root, 'el-alert').find((node) => node.props.title === '加载失败')
      assert.ok(alert)
    } else assert.ok(view.messages.some((m) => m.level === 'error' && m.text === '加载失败'))
    assert.deepEqual(view.errors, [])
  })
