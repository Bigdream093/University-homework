import {
  assert,
  button,
  click,
  input,
  mountView,
  nodes,
  test,
  textOf,
} from './_support/business-interactions.js'

test('临时课程：小组草稿保存后打开分组设置，返回时刷新小组并可发布', async () => {
  let groupTemplates = [],
    assignments = [],
    snapshots = [],
    formationState = 'open',
    groupingIssue = ''
  const roster = [{ id: 8, name: '甲', username: '8001', status: 'active' }]
  const view = await mountView('source/_shared/web/pages/TchCourseview.vue', {
    dependencies: { 'useDraggableTabs.js': { useDraggableTabs: () => {} } },
    handler: async (config, body) => {
      if (config.url === '/courses/1')
        return { id: 1, name: '期中与期末', status: 'active', course_type: 'temporary' }
      if (config.url === '/courses/1/students') return roster
      if (config.url === '/courses/1/groups') return groupTemplates
      if (config.url === '/assignments/2/groups') return snapshots
      if (config.url === '/courses/1/group-formation')
        return { state: formationState, grouping_issue: groupingIssue }
      if (config.url === '/courses/1/assignments') {
        if (config.method === 'get') return assignments
        const draft = { ...body, id: 2, course_id: 1, status: 'draft' }
        assignments = [draft]
        return draft
      }
      if (config.url === '/assignments/2/groups/snapshot') {
        assert.deepEqual(body, {})
        snapshots = [{ id: 4, name: '一组', members: roster, submitter_id: 8 }]
        return {}
      }
      if (config.url === '/assignments/2/publish') {
        assignments = [{ ...assignments[0], status: 'published', groups_locked: 1 }]
        return {}
      }
      throw Error('Unexpected request ' + config.url)
    },
  })
  const stats = nodes(view.root, 'div').find((node) => node.props.class?.includes('course-stats'))
  const [studentCount, reviewCount] = nodes(stats, 'button')
  const tabs = nodes(view.root, 'el-tabs')[0]
  assert.deepEqual(
    nodes(tabs, 'el-tab-pane').map((pane) => pane.props.label),
    ['作业管理', '成绩汇总', '学生名单'],
  )
  assert.equal(tabs.props.modelValue, 'assignments')
  const pane = (name) => nodes(tabs, 'el-tab-pane').find((node) => node.props.name === name)
  assert.equal(nodes(pane('summary'), 'CourseSummary').length, 0)
  assert.match(textOf(stats), /暂无待截止作业/)
  assert.match(textOf(reviewCount), /0\s*未批改/)
  await click(studentCount)
  const rosterDialog = nodes(view.root, 'el-dialog').find((node) => node.props.title === '学生名单')
  assert.ok(rosterDialog.props.modelValue)
  assert.match(textOf(rosterDialog), /手动添加/)
  assert.match(textOf(rosterDialog), /导入Excel名单/)
  await input(rosterDialog, false)
  await input(tabs, 'students')
  assert.match(textOf(pane('students')), /手动添加/)
  assert.match(textOf(pane('students')), /导入Excel名单/)
  await click(button(view, '新建作业'))
  const titleField = nodes(view.root, 'el-form-item').find(
    (node) => node.props.label === '作业标题',
  )
  await input(nodes(titleField, 'el-input')[0], '期末作业')
  await input(
    nodes(view.root, 'el-input').find((field) => field.props.type === 'textarea'),
    '说明小组完成的任务',
  )
  await input(
    nodes(view.root, 'el-radio-group').find((node) => node.props.modelValue === 'individual'),
    'group',
  )
  await click(button(view, '保存'))
  const groupDialog = nodes(view.root, 'el-dialog').find(
    (node) => node.props.title === '本次作业固定分组',
  )
  assert.ok(groupDialog.props.modelValue)
  assert.match(textOf(groupDialog), /请先在课程分组中完成并锁定名单/)
  await click(button(view, '管理课程小组'))
  groupTemplates = [{ id: 3, name: '第 1 组', members: roster }]
  formationState = 'locked'
  await click(button(view, '返回作业快照'))
  groupingIssue = '还有 1 人未分组。'
  await click(button(view, '管理课程小组'))
  await click(button(view, '返回作业快照'))
  assert.match(textOf(groupDialog), /还有 1 人未分组/)
  assert.doesNotMatch(textOf(groupDialog), /生成全班快照/)
  groupingIssue = ''
  await click(button(view, '管理课程小组'))
  await click(button(view, '返回作业快照'))
  await click(button(view, '生成全班快照'))
  assert.match(textOf(groupDialog), /1 组 · 1 人/)
  await input(groupDialog, false)
  await click(button(view, '发布'))
  assert.match(textOf(view.root), /已发布/)
  await input(tabs, 'summary')
  assert.equal(nodes(pane('summary'), 'CourseSummary')[0].props['course-id'], '1')
  assert.doesNotMatch(textOf(view.root), /期末作业/)
  await input(tabs, 'assignments')
  assert.equal(nodes(pane('summary'), 'CourseSummary').length, 0)
  assert.match(textOf(pane('assignments')), /期末作业/)
  assert.deepEqual(view.errors, [])
})
