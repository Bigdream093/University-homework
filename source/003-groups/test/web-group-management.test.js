import assert from 'node:assert/strict'
import test from 'node:test'
import {
  button,
  click,
  input,
  mountView,
  nodes,
  settle,
} from '../../_app/test/web/helpers/view-harness.js'

test('教师创建小组时连续保存只提交一次', async () => {
  let finishSave
  const view = await mountView('source/003-groups/web/GroupFormation.vue', {
    props: { courseId: 1, readonly: false },
    dependencies: {
      'useRefresh.js': { useRefresh: (load) => load() },
      'CourseGroups.vue': {
        default: {
          setup:
            (_, { slots }) =>
            () =>
              slots['group-actions']?.({ busy: false }),
        },
      },
    },
    handler: async (config) => {
      if (config.method === 'get')
        return config.url.endsWith('/students')
          ? [{ id: 8, name: '甲', username: '8001', status: 'active' }]
          : []
      if (config.method === 'post' && config.url === '/courses/1/groups')
        return new Promise((resolve) => {
          finishSave = resolve
        })
      throw Error('Unexpected request ' + config.url)
    },
  })
  await click(button(view, '创建小组'))
  await input(nodes(view.root, 'el-input')[0], '一组')
  nodes(view.root, 'el-checkbox')[0].props.onChange(true)
  await settle()
  await input(nodes(view.root, 'el-select')[0], 8)
  const save = button(view, '保存').props.onClick
  const first = save()
  await settle()
  const repeated = save()
  await settle()
  assert.equal(
    view.requests.filter(
      (request) => request.url === '/courses/1/groups' && request.method === 'post',
    ).length,
    1,
  )
  assert.equal(button(view, '保存').props.loading, true)
  finishSave({ id: 1 })
  await Promise.all([first, repeated])
})
