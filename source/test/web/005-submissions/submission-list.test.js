import test from 'node:test'
import assert from 'node:assert/strict'
import api from '../../../web/src/shared/base/api/apiRequest.js'
import { validateSubmissionPage } from '../../../web/src/modules/grading/listContract.js'
import { mountView, nodes, textOf, input, settle, waitFor } from '../helpers/view-harness.js'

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
test('异常接口显示错误与重试，隐藏空表和零统计', async () => {
  const view = await mountView('modules/grading/AssignmentSubmissions.vue', {
    handler: async (config) => (config.url === '/assignments/1' ? { id: 1 } : '<html>'),
  })
  assert.equal(nodes(view.root, 'el-table').length, 0)
  assert.match(
    nodes(view.root, 'el-alert').find((n) => n.props.type === 'error').props.title,
    /格式异常/,
  )
  assert.match(textOf(view.root), /重新加载/)
})

for (const relative of ['modules/grading/AssignmentSubmissions.vue', 'modules/grading/ReviewInbox.vue'])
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

test('待批改收件箱：卸载后不发送待执行的搜索或显示失败提示', async (t) => {
  const view = await mountView('modules/grading/ReviewInbox.vue', {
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
