import {
  assert,
  course,
  findNodes,
  mountView,
  settle,
  test,
  textOf,
} from '../../_app/test/web/helpers/frontend-regressions.js'
import { onMounted, reactive } from 'vue'
import { mountView as mountComponent } from '../../_app/test/web/helpers/view-harness.js'

const viewPath = 'source/002-courses/web/StuCourses.vue'

test('学生课程列表显示进行中的课程及入口，隐藏归档记录', async () => {
  const view = await mountView(viewPath, {
    response: [
      {
        ...course,
        code: 'C101',
        description: '历史课程说明',
        pending_count: 3,
        returned_count: 1,
        pending_group_action_count: 2,
        next_deadline: '2026-12-21 18:00:00',
      },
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
  for (const label of [
    '规划设计',
    '2026 秋季 · C101',
    '待提交 3 份',
    '退回重交 1 份',
    '组队待处理 2 条',
    '最近截止 2026-12-21 18:00',
    '无未读通知',
    '进入课程',
  ])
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

test('学生课程提醒按服务器时间显示剩余天数和小时，跳过更早截止的已批改作业', async () => {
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
            can_submit: true,
            effective_deadline: '2026-10-18 17:00:00',
            server_now: '2026-10-17 12:00:00',
          },
          {
            id: 2,
            title: '第二次作业',
            status: 'published',
            can_submit: true,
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
  assert.match(content, /最近待交作业[\s\S]*第二次作业/)
  assert.deepEqual(view.errors, [])
})

test('[core-02] 切换课程请求失败时不会保留前一门课程的作业或已访问栏目', async () => {
  const route = reactive({ params: { id: '1' }, query: {} })
  let failNext
  const pending = new Promise((_, reject) => {
    failNext = reject
  })
  const view = await mountComponent('source/_shared/web/pages/StuCourseview.vue', {
    route,
    dependencies: {
      'useRefresh.js': { useRefresh: (load) => onMounted(load) },
      'useDraggableTabs.js': { useDraggableTabs: () => {} },
    },
    handler: async ({ url }) => {
      if (url === '/courses/1')
        return {
          id: 1,
          name: '上一门课程',
          status: 'active',
          group_enabled: true,
          pending_group_action_count: 1,
        }
      if (url === '/courses/1/assignments')
        return [{ id: 10, title: '上一门课的作业', status: 'published', can_submit: true }]
      if (url === '/courses/2') return pending
      if (url === '/courses/2/assignments') return []
      throw Error(url)
    },
  })
  try {
    assert.match(textOf(view.root), /上一门课程/)
    assert.match(textOf(view.root), /上一门课的作业/)
    assert.equal(
      findNodes(view.root, 'el-tab-pane').find((node) => node.props.name === 'groups')?.props.label,
      '小组（1）',
    )
    route.params.id = '2'
    await settle()
    assert.doesNotMatch(textOf(view.root), /上一门课程|上一门课的作业/)
    assert.equal(findNodes(view.root, 'el-tab-pane').length, 0)
    failNext({ response: { status: 500, data: { message: '新课程暂不可用' } } })
    await settle()
    assert.doesNotMatch(textOf(view.root), /上一门课程|上一门课的作业/)
    assert.ok(findNodes(view.root, 'el-alert').length)
  } finally {
    failNext({ response: { status: 500 } })
    view.dispose()
  }
})

for (const teacher of [false, true]) {
  for (const temporary of [false, true]) {
    for (const enabled of [false, true]) {
      test(`课程栏目：${teacher ? '教师' : '学生'} · ${temporary ? '作业发布' : '日常教学'} · 分组${enabled ? '开启' : '关闭'}`, async () => {
        const view = await mountComponent(
          'source/_shared/web/pages/' + (teacher ? 'Tch' : 'Stu') + 'Courseview.vue',
          {
            dependencies: {
              'useRefresh.js': { useRefresh: (load) => onMounted(load) },
              'useDraggableTabs.js': { useDraggableTabs: () => {} },
            },
            handler: async ({ url }) => {
              if (url === '/courses/1')
                return {
                  id: 1,
                  name: '课程',
                  status: 'active',
                  course_type: temporary ? 'temporary' : 'regular',
                  group_enabled: enabled,
                }
              if (url.endsWith('/students') || url.endsWith('/assignments')) return []
              throw Error(url)
            },
          },
        )
        const labels = findNodes(view.root, 'el-tab-pane').map((n) => n.props.label)
        const expected = teacher ? ['作业管理', '成绩汇总', '学生名单'] : ['作业']
        if (!temporary) expected.push('通知', '学习资料')
        if (enabled) expected.push(teacher ? '分组' : '小组')
        assert.deepEqual(labels.sort(), expected.sort())
        assert.deepEqual(view.errors, [])
        view.dispose()
      })
    }
  }
}
