import {
  assert,
  button,
  click,
  input,
  nodes,
  summary,
  test,
} from '../../_shared/test/_support/business-interactions.js'

test('待定总成绩导出前可取消或继续', async () => {
  let calls = 0
  const view = await summary({
    pending: true,
    confirm: async () => {
      if (++calls === 1) throw Error('cancel')
    },
  })
  await click(button(view, '导出成绩表'))
  assert.equal(calls, 1)
  assert.equal(view.downloads.length, 0)
  await click(button(view, '导出成绩表'))
  assert.equal(calls, 2)
  assert.equal(view.downloads.length, 1)
})

test('汇总页：权重不匹配禁止保存，平均分配后导出先保存再下载', async () => {
  const view = await summary()
  await input(nodes(view.root, 'el-input-number')[0], 50)
  assert.equal(button(view, '保存设置').props.disabled, true)
  await click(button(view, '占比设置'))
  await click(button(view, '平均分配'))
  await click(button(view, '返回核对'))
  assert.equal(button(view, '保存设置').props.disabled, false)
  await click(button(view, '导出成绩表'))
  assert.deepEqual(
    view.requests
      .filter((r) => r.url.endsWith('/grade-config') || r.url.endsWith('/downloads/ticket'))
      .map((r) => [r.method, r.url]),
    [
      ['put', '/courses/1/grade-config'],
      ['post', '/downloads/ticket'],
    ],
  )
  assert.equal(
    view.requests.find((r) => r.url.endsWith('/grade-config')).body.weights[0].grade_weight,
    50,
  )
  assert.deepEqual(view.requests.find((r) => r.url.endsWith('/downloads/ticket')).body, {
    kind: 'course-summary',
    id: 1,
  })
  assert.deepEqual(view.downloads, [['/api/download-files/test-ticket', '设计课-成绩汇总.xlsx']])
  assert.equal(button(view, '保存设置').props.disabled, true)
})

test('汇总页：Windows 使用原生下载导出成绩表', async () => {
  const saved = []
  const view = await summary({
    nativeDownloads: {
      supportsCourseSummaryDownload: true,
      async saveDownloadFile(payload) {
        saved.push(payload)
        return { state: 'starting' }
      },
    },
  })
  await click(button(view, '导出成绩表'))
  assert.equal(saved.length, 1)
  assert.equal(saved[0].endpoint, '/api/courses/1/summary/export')
  assert.equal(saved[0].fileName, '设计课-成绩汇总.xlsx')
  assert.equal(view.downloads.length, 0)
  assert.ok(!view.requests.some((r) => r.url.endsWith('/downloads/ticket')))
})

test('汇总页：保存请求进行中恢复原占比，仍保留为待保存修改', async () => {
  const enteredSave = Promise.withResolvers()
  const finishSave = Promise.withResolvers()
  const view = await summary({
    beforeSave(body) {
      enteredSave.resolve(body)
      return finishSave.promise
    },
  })

  await input(nodes(view.root, 'el-input-number')[0], 50)
  await click(button(view, '占比设置'))
  await click(button(view, '平均分配'))
  await click(button(view, '返回核对'))
  const saving = click(button(view, '保存设置'))
  try {
    const submitted = await enteredSave.promise
    assert.equal(submitted.daily_ratio, 50)
    assert.equal(submitted.weights[0].grade_weight, 50)
    await input(nodes(view.root, 'el-input-number')[0], 40)
    await click(button(view, '占比设置'))
    await click(button(view, '平均分配'))
    await click(button(view, '返回核对'))
  } finally {
    finishSave.resolve()
    await saving
  }

  assert.equal(nodes(view.root, 'el-input-number')[0].props.modelValue, 40)
  assert.equal(button(view, '保存设置').props.disabled, false)
  await click(button(view, '保存设置'))
  const saves = view.requests.filter((r) => r.url.endsWith('/grade-config'))
  assert.deepEqual(
    saves.map(({ body }) => [body.daily_ratio, body.weights[0].grade_weight]),
    [
      [50, 50],
      [40, 40],
    ],
  )
  assert.equal(button(view, '保存设置').props.disabled, true)
})
