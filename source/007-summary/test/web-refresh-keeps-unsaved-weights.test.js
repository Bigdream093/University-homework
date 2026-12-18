import {
  assert,
  api,
  button,
  click,
  effectScope,
  input,
  nodes,
  openSummaryWorkspace,
  reactive,
  settle,
  summary,
  summaryData,
  test,
  textOf,
  waitFor,
} from '../../_shared/test/_support/business-interactions.js'
import { useCourseSummary } from '../web/behaviors/useCourseSummary.js'

test('成绩汇总：刷新数据不会覆盖未保存的占比草稿', async () => {
  const view = await summary()
  await click(button(view, '占比设置'))
  await input(nodes(view.root, 'el-input-number')[0], 35)
  await click(button(view, '返回核对'))
  await openSummaryWorkspace(view)
  await click(button(view, '修改评分'))
  await input(
    nodes(view.root, 'el-input-number').find((node) => node.props.modelValue === 80),
    100,
  )
  await click(button(view, '保存评分'))
  await settle()
  await click(button(view, '占比设置'))
  assert.equal(nodes(view.root, 'el-input-number')[0].props.modelValue, 35)
  await waitFor(() => textOf(view.root).includes('35%'), '后端试算恢复占比草稿')
})

test('成绩汇总：切换课程清空旧数据和草稿，空课程不触发试算或导出', async () => {
  const props = reactive({ courseId: 1 })
  const calls = []
  const originalAdapter = api.defaults.adapter
  const scope = effectScope()
  const first = summaryData()
  const second = { ...summaryData(), config: { daily_ratio: 30, final_ratio: 70 }, students: [] }
  let releaseSecond
  api.defaults.adapter = async (config) => {
    const { url } = config
    calls.push(url)
    let data
    if (url === '/courses/1/summary') data = first
    else if (url === '/courses/2/summary')
      data = await new Promise((resolve) => {
        releaseSecond = resolve
      })
    else if (url.endsWith('/grade-preview'))
      data = { config: { final_ratio: 100 - JSON.parse(config.data).daily_ratio } }
    else throw Error('Unexpected request ' + url)
    return { data: structuredClone(data), status: 200, headers: {}, config }
  }
  try {
    const state = scope.run(() => useCourseSummary(props, { start: () => calls.push('download') }))
    await settle()
    state.draft.daily_ratio = 25
    assert.equal(state.dirty.value, true)
    props.courseId = 2
    await settle()
    assert.equal(state.loading.value, true)
    assert.deepEqual(state.students.value, [])
    assert.equal(state.dirty.value, false)
    releaseSecond(second)
    await settle()
    assert.equal(state.draft.daily_ratio, 30)
    assert.ok(calls.includes('/courses/2/grade-preview'))
    props.courseId = null
    await settle()
    assert.equal(state.loading.value, false)
    assert.deepEqual(state.assignments.value, [])
    const previousCalls = calls.length
    await state.exportExcel()
    assert.equal(await state.previewNow(), false)
    assert.equal(calls.length, previousCalls)
  } finally {
    scope.stop()
    api.defaults.adapter = originalAdapter
  }
})

test('成绩表只显示有效权重，零占比平时作业仍可配置，期末按课程比例显示', async () => {
  const props = reactive({ courseId: null })
  const scope = effectScope()
  try {
    const state = scope.run(() => useCourseSummary(props, {}))
    const { assignments, config } = summaryData()
    state.assignments.value = [
      ...assignments,
      { ...assignments[0], id: 3, grade_weight: 0, status: 'closed' },
      { ...assignments[0], id: 4, counts_toward_grade: 0 },
      { ...assignments[0], id: 5, status: 'draft' },
    ]
    state.syncSaved(config)
    const ids = () => state.visibleAssignments.value.map((a) => a.id)
    assert.deepEqual(ids(), [1])
    assert.equal(state.finalColumnAssignment.value.id, 2)
    assert.deepEqual(
      state.weightRows.value.map((a) => a.id),
      [1, 3],
    )
    state.draft.weights[1] = 0
    state.draft.weights[3] = 40
    assert.deepEqual(ids(), [3])
    state.draft.daily_ratio = 0
    assert.deepEqual(ids(), [])
    assert.equal(state.finalColumnAssignment.value.id, 2)
    state.onlyCourseGrades.value = true
    assert.deepEqual(ids(), [])
    assert.equal(state.finalColumnAssignment.value, null)
  } finally {
    scope.stop()
  }
})
