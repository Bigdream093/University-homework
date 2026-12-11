import {
  assert,
  course,
  findNodes,
  mountView,
  settle,
  test,
  textOf,
} from '../../_app/test/web/helpers/frontend-regressions.js'
import { onMounted } from 'vue'
import { mountView as mountComponent } from '../../_app/test/web/helpers/view-harness.js'

const viewPath = 'source/002-courses/web/StuCourses.vue'

test('学生课程列表显示进行中的课程及入口，隐藏归档记录', async () => {
  const view = await mountView(viewPath, {
    response: [
      { ...course, description: '历史课程说明' },
      { ...course, id: 8, name: '已归档课程', status: 'archived' },
      { ...course, id: 12, name: '期末工作坊', course_type: 'temporary', semester: '' },
    ],
  })
  assert.equal(view.requests[0].url, '/my/courses')
  const cards = findNodes(view.root, 'router-link')
  assert.deepEqual(
    cards.map((card) => card.props.to),
    ['/student/courses/7', '/student/courses/12'],
  )
  const active = textOf(cards[0])
  for (const label of ['规划设计', '2026 秋季', '3 项进行中作业', '无通知', '进入课程'])
    assert.ok(active.includes(label), label)
  assert.match(textOf(cards[1]), /期末工作坊/)
  assert.doesNotMatch(
    textOf(view.root),
    /已归档课程|往期课程|邀请码|日常教学|作业发布|历史课程说明/,
  )
})

test('学生课程列表请求失败后可重试，只有归档记录时显示空态', async () => {
  let attempts = 0
  const view = await mountView(viewPath, {
    response: (config) => {
      assert.equal(config.url, '/my/courses')
      if (++attempts === 1) {
        throw { config, response: { status: 500, data: { message: '课程暂时无法加载' } } }
      }
      return [{ ...course, status: 'archived' }]
    },
  })
  assert.equal(findNodes(view.root, 'el-alert')[0]?.props.title, '课程暂时无法加载')
  assert.equal(findNodes(view.root, 'router-link').length, 0)
  const retry = findNodes(view.root, 'el-button').find((node) => textOf(node).trim() === '重试')
  await retry.props.onClick()
  await settle()
  assert.equal(attempts, 2)
  assert.equal(findNodes(view.root, 'el-alert').length, 0)
  assert.equal(findNodes(view.root, 'router-link').length, 0)
  assert.match(textOf(view.root), /暂无进行中的课程/)
})

test('学生课程提醒按服务器时间显示剩余天数和小时，已批改状态与倒计时分开显示', async () => {
  const view = await mountComponent('source/_shared/web/pages/StuCourseview.vue', {
    dependencies: {
      'useRefresh.js': { useRefresh: (load) => onMounted(load) },
      'useDraggableTabs.js': { useDraggableTabs: () => {} },
    },
    handler: async (config) => {
      if (config.url === '/courses/1') return { id: 1, name: '计算机辅助设计', status: 'active' }
      if (config.url === '/courses/1/assignments')
        return [
          {
            id: 1,
            title: '首次大作业',
            status: 'published',
            submission_status: 'graded',
            effective_deadline: '2026-10-26 17:00:00',
            server_now: '2026-10-17 12:00:00',
          },
        ]
      throw Error('Unexpected request ' + config.url)
    },
  })
  const content = textOf(view.root)
  assert.match(content, /剩余 9 天 5 小时/)
  assert.doesNotMatch(content, /剩余 10 天/)
  assert.match(content, /已批改/)
  assert.deepEqual(view.errors, [])
})
