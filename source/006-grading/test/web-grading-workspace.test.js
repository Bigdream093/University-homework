import {
  assert,
  assignment,
  button,
  click,
  grading,
  input,
  mountView,
  nodes,
  row,
  settle,
  test,
} from '../../_shared/test/_support/business-interactions.js'

test('批改页：归档禁止评分和退回，筛选及搜索仍可用', async () => {
  const view = await grading({ archived: true })
  assert.equal(button(view, '评分').props.disabled, true)
  assert.equal(button(view, '退回').props.disabled, true)
  await input(nodes(view.root, 'el-radio-group')[0], 'graded')
  assert.equal(nodes(view.root, 'el-table')[0].props.data.length, 0)
  await input(nodes(view.root, 'el-radio-group')[0], 'submitted')
  await input(nodes(view.root, 'el-input')[0], '不存在')
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(nodes(view.root, 'el-table')[0].props.data.length, 0)
})

test('批改页：打开评分、拒绝越界、保存0分、刷新列表并清理草稿', async () => {
  const view = await grading()
  await click(button(view, '评分'))
  await input(nodes(view.root, 'el-input-number')[0], 101)
  await click(button(view, '保存评分'))
  assert.equal(view.requests.filter((r) => r.method === 'post').length, 0)
  await input(nodes(view.root, 'el-input-number')[0], 0)
  await input(
    nodes(view.root, 'el-input').find((n) => n.props.type === 'textarea'),
    '需改进',
  )
  await click(button(view, '保存评分'))
  assert.deepEqual(view.requests.find((r) => r.url.endsWith('/grade')).body, {
    score: 0,
    comment: '需改进',
    id: 10,
    kind: 'individual',
    expected_status: 'submitted',
    expected_submit_count: 1,
  })
  assert.equal(nodes(view.root, 'el-dialog').length, 0)
  await input(nodes(view.root, 'el-radio-group')[0], 'graded')
  assert.equal(nodes(view.root, 'el-table')[0].props.data[0].status, 'graded')
  assert.deepEqual(sessionStorage.values(), [])
})

test('批改页：关闭后重开保留草稿，放弃草稿恢复服务端原值并清空缓存', async () => {
  const view = await grading()
  await click(button(view, '评分'))
  await input(nodes(view.root, 'el-input-number')[0], 75)
  await input(
    nodes(view.root, 'el-input').find((n) => n.props.type === 'textarea'),
    '补充说明',
  )
  await click(button(view, '关闭'))
  assert.ok(sessionStorage.values().some((value) => value.includes('补充说明')))
  await click(button(view, '评分'))
  assert.equal(nodes(view.root, 'el-input-number')[0].props.modelValue, 75)
  assert.equal(
    nodes(view.root, 'el-input').find((n) => n.props.type === 'textarea').props.modelValue,
    '补充说明',
  )
  assert.equal(view.requests.filter((request) => request.method === 'post').length, 0)
  await click(button(view, '放弃草稿'))
  assert.equal(nodes(view.root, 'el-input-number')[0].props.modelValue, null)
  assert.equal(
    nodes(view.root, 'el-input').find((n) => n.props.type === 'textarea').props.modelValue,
    '',
  )
  assert.deepEqual(sessionStorage.values(), [])
  assert.equal(view.requests.filter((request) => request.method === 'post').length, 0)
})

test('批改页：不参与评分的作业可直接确认已阅', async () => {
  const view = await grading({ countsTowardGrade: false })
  await click(button(view, '批阅'))
  assert.equal(nodes(view.root, 'el-input-number').length, 0)
  await click(button(view, '确认已阅'))
  const request = view.requests.find((entry) => entry.url.endsWith('/grade'))
  assert.equal(request.body.score, null)
  assert.equal(request.body.comment, '')
})

test('看图评分：保存并跳过已评记录到下一份未评分', async () => {
  const saved = [],
    first = row({
      previews: [
        { id: 1, name: '一', thumbnail: 'one', preview: 'one-full' },
        { id: 2, name: '二', thumbnail: 'two', preview: 'two-full' },
      ],
    }),
    next = row({ id: 12, api_base: '/submissions/12' })
  const view = await mountView('source/006-grading/web/components/GradeWorkspace.vue', {
    props: {
      modelValue: true,
      row: first,
      assignment: assignment(),
      rows: [first, row({ id: 11, api_base: '/submissions/11', status: 'graded' }), next],
      onSaved: (...args) => saved.push(args),
    },
    handler: async () => ({ id: 10, success: true, message: 'ok' }),
  })
  await input(nodes(view.root, 'el-input-number')[0], 100)
  await click(button(view, '保存并下一份待批改'))
  assert.deepEqual(view.requests[0].body, {
    score: 100,
    comment: '',
    id: 10,
    kind: 'individual',
    expected_status: 'submitted',
    expected_submit_count: 1,
  })
  assert.equal(saved.length, 1)
  assert.equal(saved[0][0].id, 10)
  assert.equal(saved[0][1], true)
  assert.equal(saved[0][2].id, 12)
  assert.deepEqual(sessionStorage.values(), [])
})

test('看图评分：最后一份只通知保存一次并关闭', async () => {
  const saved = [],
    closed = [],
    first = row()
  const view = await mountView('source/006-grading/web/components/GradeWorkspace.vue', {
    props: {
      modelValue: true,
      row: first,
      assignment: assignment(),
      rows: [first],
      onSaved: (...args) => saved.push(args),
      'onUpdate:modelValue': (value) => closed.push(value),
    },
    handler: async () => ({ id: 10, success: true, message: 'ok' }),
  })
  await input(nodes(view.root, 'el-input-number')[0], 0)
  await click(button(view, '保存并下一份待批改'))
  assert.equal(saved.length, 1)
  assert.equal(saved[0][0].api_base, first.api_base)
  assert.deepEqual(closed, [], '是否关闭由父级工作区处理')
})

test('看图评分：保存请求未结束时连续点击只提交一次', async () => {
  let finish
  const saved = [],
    first = row()
  const view = await mountView('source/006-grading/web/components/GradeWorkspace.vue', {
    props: {
      modelValue: true,
      row: first,
      assignment: assignment(),
      rows: [first],
      onSaved: (...args) => saved.push(args),
    },
    handler: async () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  })
  await input(nodes(view.root, 'el-input-number')[0], 80)
  const save = button(view, '保存评分').props.onClick
  const pending = save()
  const repeated = save()
  await settle()
  assert.equal(view.requests.length, 1)
  finish({ id: 10, success: true, message: 'ok' })
  await Promise.all([pending, repeated])
  assert.equal(saved.length, 1)
})
