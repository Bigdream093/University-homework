import assert from 'node:assert/strict'
import test from 'node:test'
import {
  button,
  click,
  input,
  mountView,
  nodes,
  textOf,
} from '../../_app/test/web/helpers/view-harness.js'

const viewPath = 'source/003-groups/web/CourseGroups.vue'
const endpoint = '/courses/1/group-formation'

test('教师保存固定人数，停止组队后按名单检查结果决定能否锁定', async () => {
  let state = {
    state: 'open',
    min_size: 1,
    max_size: 3,
    eligible_count: 3,
    own: [],
    ungrouped: [],
  }
  const view = await mountView(viewPath, {
    props: { courseId: 1, teacher: true },
    handler: async ({ method, url }, body) => {
      assert.equal(url, endpoint)
      if (method === 'get') return state
      switch (body.action) {
        case 'save_rules':
          state = { ...state, min_size: body.min_size, max_size: body.max_size }
          break
        case 'review':
          state = { ...state, state: 'review', grouping_issue: '还有 1 人未分组。' }
          break
        case 'lock':
          state = { ...state, state: 'locked' }
          break
        default:
          assert.fail('Unexpected action ' + body.action)
      }
      return state
    },
  })

  await input(nodes(view.root, 'el-radio-group')[0], 'fixed')
  await input(nodes(view.root, 'el-input-number')[0], 2)
  assert.match(textOf(view.root), /无法全部按 2 人成组/)
  await click(button(view, '保存规则'))
  await click(button(view, '停止学生组队'))
  assert.equal(button(view, '锁定分组').props.disabled, true)
  assert.match(textOf(view.root), /还有 1 人未分组/)

  state = { ...state, grouping_issue: '' }
  await click(button(view, '刷新'))
  await click(button(view, '锁定分组'))
  assert.match(textOf(view.root), /已锁定/)
  assert.deepEqual(
    view.requests.filter(({ method }) => method === 'post').map(({ body }) => body),
    [{ action: 'save_rules', min_size: 2, max_size: 2 }, { action: 'review' }, { action: 'lock' }],
  )
})

test('[core-05] 学生处理收到的邀请，发出的入组申请不算待办，停止后隐藏入口', async () => {
  const reported = []
  let state = {
    state: 'open',
    open: true,
    user_id: 8,
    min_size: 1,
    max_size: 3,
    own: [],
    available: [{ id: 4, name: '第 1 组', size: 1 }],
    pending_action_count: 1,
    requests: [{ id: 10, kind: 'invite', group_id: 9, student_id: 8, group_name: '邀请组' }],
  }
  const view = await mountView(viewPath, {
    props: { courseId: 1, onPendingCount: (...args) => reported.push(args) },
    handler: async ({ method, url }, body) => {
      assert.equal(url, endpoint)
      if (method === 'post' && body.action === 'reject') {
        assert.deepEqual(body, { action: 'reject', request_id: 10 })
        state = { ...state, pending_action_count: 0, requests: [] }
      } else if (method === 'post') {
        assert.deepEqual(body, { action: 'request', group_id: 4 })
        state = {
          ...state,
          requests: [{ id: 9, kind: 'request', group_id: 4, group_name: '第 1 组' }],
        }
      }
      return state
    },
  })
  assert.deepEqual(reported.at(-1), [1, 1])
  await click(button(view, '拒绝'))
  assert.deepEqual(reported.at(-1), [0, 1])
  await click(button(view, '申请加入'))
  assert.deepEqual(reported.at(-1), [0, 1])
  assert.equal(button(view, '已申请').props.disabled, true)
  assert.match(textOf(view.root), /等待处理/)
  state = { ...state, state: 'review', open: false, available: [], requests: [] }
  await click(button(view, '刷新'))
  assert.doesNotMatch(textOf(view.root), /申请加入|创建小组|已申请/)
  assert.equal(view.requests.filter(({ method }) => method === 'post').length, 2)
})
