import test from 'node:test'

import assert from 'node:assert/strict'

import api from '../../_shared/web/shared/base/api/apiRequest.js'

import { assignment, reactive } from '../../_shared/test/_support/business-interactions.js'

import { validateSubmissionPage } from '../web/listContract.js'

import {
  mountView,
  nodes,
  textOf,
  input,
  settle,
  waitFor,
} from '../../_app/test/web/helpers/view-harness.js'

test('待批改收件箱：卸载后不发送待执行的搜索或显示失败提示', async (t) => {
  const view = await mountView('source/006-grading/web/ReviewInbox.vue', {
    handler: () => ({ rows: [], total: 1 }),
  })
  await input(nodes(view.root, 'el-input')[0], 'alice')
  view.dispose()
  const adapter = api.defaults.adapter
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let requests = 0
  globalThis.localStorage = { getItem: () => null }
  api.defaults.adapter = async (config) => {
    requests++
    return { data: { rows: [], total: 1 }, status: 200, headers: {}, config }
  }
  t.after(() => {
    api.defaults.adapter = adapter
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else delete globalThis.localStorage
  })
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(requests, 0)
  assert.deepEqual(view.messages, [])
})

test('异常接口显示错误与重试，隐藏空表和零统计', async () => {
  const view = await mountView('source/006-grading/web/AssignmentSubmissions.vue', {
    handler: async (config) => (config.url === '/assignments/1' ? { id: 1 } : '<html>'),
  })
  assert.equal(nodes(view.root, 'el-table').length, 0)
  assert.match(
    nodes(view.root, 'el-alert').find((n) => n.props.type === 'error').props.title,
    /格式异常/,
  )
  assert.match(textOf(view.root), /重新加载/)
})

test('切换待批改作业时清除上一份作业的列表和统计', async () => {
  const route = reactive({ params: { id: '1' }, query: {} })
  let releaseDetail
  const view = await mountView('source/006-grading/web/AssignmentSubmissions.vue', {
    route,
    handler: async (config) => {
      if (config.url === '/assignments/1') return assignment({ title: '第一份作业' })
      if (config.url === '/assignments/2')
        return new Promise((resolve) => {
          releaseDetail = resolve
        })
      if (config.url.endsWith('/submissions'))
        return {
          rows: [],
          total: 100,
          page: config.params.page,
          page_size: 50,
          counts: {},
          stats: {},
        }
      throw Error('Unexpected request ' + config.url)
    },
  })
  try {
    nodes(view.root, 'el-pagination')[0].props['onUpdate:currentPage'](2)
    await settle()
    assert.match(textOf(view.root), /第一份作业/)
    route.params.id = '2'
    await settle()
    assert.doesNotMatch(textOf(view.root), /第一份作业/)
    releaseDetail(assignment({ id: 2, title: '第二份作业' }))
    await settle()
    assert.match(textOf(view.root), /第二份作业/)
    assert.equal(
      view.requests.find(({ url }) => url === '/assignments/2/submissions').params.page,
      1,
    )
  } finally {
    view.dispose()
  }
})

test('新版分页不再本地筛选，格式异常不能作为空表', () => {
  const data = {
    rows: [],
    total: 90,
    page: 2,
    page_size: 25,
    counts: { all: 90 },
    stats: { all: 87 },
  }
  assert.equal(validateSubmissionPage(data), data)
  for (const invalid of [null, {}, '<html>', { rows: [] }])
    assert.throws(() => validateSubmissionPage(invalid), /格式异常/)
})

for (const relative of [
  'source/006-grading/web/AssignmentSubmissions.vue',
  'source/006-grading/web/ReviewInbox.vue',
])
  test(`${relative}：分页后搜索只请求一次，并等待最后一次输入`, async () => {
    const view = await mountView(relative, {
      handler: async (config) =>
        config.url === '/assignments/1'
          ? { id: 1 }
          : {
              rows: [],
              total: 100,
              page: config.params?.page || 1,
              page_size: 50,
              counts: {},
              stats: {},
            },
    })
    const listCalls = () => view.requests.filter((request) => request.url !== '/assignments/1')
    nodes(view.root, 'el-pagination')[0].props['onUpdate:currentPage'](2)
    await settle()
    const before = listCalls().length
    const field = nodes(view.root, 'el-input')[0]
    await input(field, 'ali')
    await input(field, 'alice')
    assert.equal(listCalls().length, before, '重置分页不能绕过搜索防抖')
    await waitFor(() => listCalls().length === before + 1)
    assert.equal(listCalls().at(-1).params.keyword, 'alice')
    assert.equal(listCalls().at(-1).params.page, 1)
    if (relative.includes('AssignmentSubmissions')) {
      nodes(view.root, 'el-pagination')[0].props['onUpdate:currentPage'](2)
      await settle()
      const previous = listCalls().length
      await input(nodes(view.root, 'el-radio-group')[0], 'submitted')
      assert.equal(listCalls().length, previous + 1, '筛选与分页重置合并为一次请求')
      assert.equal(listCalls().at(-1).params.status, 'submitted')
    }
  })

test('迟交只作为独立筛选，可与不同批改状态组合', async () => {
  const view = await mountView('source/006-grading/web/AssignmentSubmissions.vue', {
    route: { params: { id: '1' }, query: { filter: 'submitted' } },
    handler: async (config) => {
      if (config.url === '/assignments/1') return assignment()
      if (config.url.endsWith('/submissions'))
        return {
          rows: [],
          total: 0,
          page: 1,
          page_size: 50,
          counts: { all: 0, submitted: 0, late: 2, returned: 0, graded: 0 },
          stats: { all: 0, submitted: 0, unsubmitted: 0, graded: 0 },
        }
      throw Error('Unexpected ' + config.url)
    },
  })
  await input(nodes(view.root, 'el-checkbox')[0], true)
  let params = view.requests.filter((request) => request.url.endsWith('/submissions')).at(-1).params
  assert.equal(params.status, 'submitted')
  assert.equal(params.late, 1)

  await input(nodes(view.root, 'el-radio-group')[0], 'graded')
  params = view.requests.filter((request) => request.url.endsWith('/submissions')).at(-1).params
  assert.equal(params.status, 'graded')
  assert.equal(params.late, 1)

  await input(nodes(view.root, 'el-radio-group')[0], 'unsubmitted')
  assert.equal(nodes(view.root, 'el-checkbox').length, 0)
  params = view.requests.filter((request) => request.url.endsWith('/submissions')).at(-1).params
  assert.equal(params.status, 'unsubmitted')
  assert.equal(params.late, undefined)
})
