import {
  assert,
  assignment,
  button,
  click,
  failure,
  grading,
  input,
  mountView,
  nodes,
  row,
  settle,
  test,
  textOf,
} from '../../_shared/test/_support/business-interactions.js'

test('批改页：移除批量评分，保留批量退回', async () => {
  const submitted = row(),
    absent = { id: null, kind: 'individual', student_id: 12, name: '未交学生', status: null }
  const view = await mountView('source/006-grading/web/AssignmentSubmissions.vue', {
    handler: async (config, body) => {
      if (config.url === '/assignments/1') return assignment()
      if (config.url.endsWith('/submissions'))
        return {
          rows: [submitted, absent],
          total: 2,
          page: 1,
          page_size: 50,
          counts: { all: 2, submitted: 1, unsubmitted: 1 },
          stats: { all: 2, submitted: 1, unsubmitted: 1, graded: 0 },
        }
      throw Error('Unexpected ' + config.url)
    },
  })
  const table = nodes(view.root, 'el-table')[0]
  table.props.onSelectionChange([submitted])
  await settle()
  assert.equal(button(view, '退回（1）').props.disabled, false)
  assert.doesNotMatch(textOf(view.root), /评分（\d+）/)

  table.props.onSelectionChange([absent])
  await settle()
  assert.equal(button(view, '退回（0）').props.disabled, true)
  assert.doesNotMatch(textOf(view.root), /未交记 0 分|缺预览|全部（/)
  assert.deepEqual(
    nodes(view.root, 'el-radio-button')
      .map(textOf)
      .map((text) => text.replace(/（.*$/, '')),
    ['未交', '待批改', '已退回', '已经评分', '全部提交', '★ 优秀'],
  )
  assert.equal(nodes(view.root, 'el-checkbox').length, 0)
})

test('工作区退回失败保留输入，重试成功后通知并关闭', async () => {
  const saved = []
  const closed = []
  const first = row()
  let rejected = true
  const view = await mountView('source/006-grading/web/components/GradeWorkspace.vue', {
    props: {
      modelValue: true,
      row: first,
      assignment: assignment(),
      rows: [first],
      onSaved: (...args) => saved.push(args),
      'onUpdate:modelValue': (value) => closed.push(value),
    },
    handler: async () => {
      if (rejected) throw failure('退回失败')
      return { results: [{ success: true, message: 'ok' }] }
    },
  })
  await click(button(view, '退回重做'))
  await input(nodes(view.root, 'el-input').at(-1), '补充图纸')
  await click(button(view, '确认退回'))

  assert.deepEqual(saved, [])
  assert.deepEqual(closed, [])
  assert.equal(nodes(view.root, 'el-input').at(-1).props.modelValue, '补充图纸')
  assert.ok(sessionStorage.values().some((value) => value.includes('补充图纸')))
  assert.equal(button(view, '确认退回').props.loading, false)

  rejected = false
  await click(button(view, '确认退回'))
  const requests = view.requests.filter(({ method }) => method === 'post')
  assert.deepEqual(
    requests.map(({ url }) => url),
    ['/assignments/1/batch-return', '/assignments/1/batch-return'],
  )
  assert.deepEqual(requests[0].body, {
    returned_reason: '补充图纸',
    items: [{ id: 10, kind: 'individual', expected_status: 'submitted', expected_submit_count: 1 }],
  })
  assert.deepEqual(requests[1].body, requests[0].body)
  assert.equal(saved.length, 1)
  assert.deepEqual(closed, [false])
  assert.deepEqual(sessionStorage.values(), [])
})

test('批改页：退回失败后重试，列表显示退回原因', async () => {
  const view = await grading({ reject: true })
  await click(button(view, '退回'))
  await input(
    nodes(view.root, 'el-input').find((n) => n.props.type === 'textarea'),
    '补充图纸',
  )
  await click(button(view, '确认退回'))
  const readsBeforeRetry = view.requests.filter(
    ({ method, url }) => method === 'get' && url.endsWith('/submissions'),
  ).length
  view.recover()
  await click(button(view, '确认退回'))
  assert.equal(
    view.requests.filter((r) => r.method === 'post').at(-1).url,
    '/assignments/1/batch-return',
  )
  assert.ok(
    view.requests.filter(({ method, url }) => method === 'get' && url.endsWith('/submissions'))
      .length > readsBeforeRetry,
  )
  await input(nodes(view.root, 'el-radio-group')[0], 'returned')
  assert.equal(nodes(view.root, 'el-table')[0].props.data[0].returned_reason, '补充图纸')
})
