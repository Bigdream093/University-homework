import { assert, click, mountView, nodes, test, textOf } from './_support/business-interactions.js'

test('课程页：学生数排除测试账号并显示最近截止作业和待批改份数', async () => {
  const view = await mountView('source/_shared/web/pages/TchCourseview.vue', {
    dependencies: { 'useDraggableTabs.js': { useDraggableTabs: () => {} } },
    handler: async (config) => {
      if (config.url === '/courses/1')
        return {
          id: 1,
          name: '设计课',
          status: 'active',
          student_count: 3,
          semester: '2026 秋季',
        }
      if (config.url.endsWith('/students'))
        return [{ name: '学生甲' }, { name: '学生乙' }, { name: '测试员账号' }]
      if (config.url.endsWith('/assignments'))
        return [
          {
            id: 1,
            title: '较晚截止作业',
            status: 'published',
            deadline: '2099-01-01 00:00:00',
            server_now: '2026-10-15 14:00:00',
            unsubmitted_count: 1,
            unsubmitted_expected_count: 3,
            pending_review_count: 2,
          },
          {
            id: 2,
            title: '最近截止作业',
            status: 'published',
            deadline: '2098-12-31 00:00:00',
            server_now: '2026-10-15 14:00:00',
            unsubmitted_count: 23,
            unsubmitted_expected_count: 25,
            pending_review_count: 3,
          },
        ]
      throw Error('Unexpected request ' + config.url)
    },
  })
  const content = textOf(view.root)
  assert.match(content, /未交 23 人/)
  assert.doesNotMatch(content, /23\/25/)
  assert.match(content, /未交/)
  const stats = nodes(view.root, 'div').find((node) => node.props.class?.includes('course-stats'))
  const [roster, unsubmitted, reviews] = nodes(stats, 'button')
  assert.match(textOf(unsubmitted), /23\s*人未交/)
  assert.match(textOf(unsubmitted), /最近截止作业 · 2098-12-31 00:00 截止/)
  await click(roster)
  assert.equal(nodes(view.root, 'el-tabs')[0].props.modelValue, 'students')
  await click(unsubmitted)
  await click(reviews)
  assert.deepEqual(view.navigations, [
    { path: '/teacher/assignments/2', query: { filter: 'unsubmitted' } },
    { path: '/teacher/reviews', query: { course_id: '1' } },
  ])
  assert.match(content, /5\s*未批改/)
  assert.match(content, /课程学生/)
  assert.match(content, /2026 秋季/)
  assert.doesNotMatch(content, /邀请码/)
  assert.deepEqual(view.errors, [])
})
