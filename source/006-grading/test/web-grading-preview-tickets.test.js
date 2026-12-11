import {
  assert,
  assignment,
  button,
  click,
  input,
  mountView,
  nodes,
  row,
  settle,
  test,
  textOf,
  waitFor,
} from '../../_shared/test/_support/business-interactions.js'

test('预览图：分批并行到达即可显示，旧票据响应不会覆盖刷新列表', async () => {
  let releaseOld,
    ticketCalls = 0,
    lists = 0
  const view = await mountView('source/006-grading/web/AssignmentSubmissions.vue', {
    route: { params: { id: '1' }, query: { filter: 'unsubmitted' } },
    handler: async (config, body) => {
      if (config.url === '/assignments/1') return assignment()
      if (config.url.endsWith('/submissions')) {
        lists++
        return {
          rows: [
            row({
              previews: Array.from({ length: lists === 1 ? 201 : 1 }, (_, index) => ({
                id: index + 1,
              })),
            }),
          ],
          total: 1,
          page: 1,
          page_size: 50,
          counts: {},
          stats: {},
        }
      }
      if (config.url === '/previews/view-ticket') {
        ticketCalls++
        if (ticketCalls === 1)
          return new Promise((resolve) => {
            releaseOld = resolve
          })
        if (body.ids.includes(201))
          return { tickets: { 201: { thumbnail: 'fast-thumb', file: 'fast-file' } } }
        return { tickets: { 1: { thumbnail: 'new-thumb', file: 'new-file' } } }
      }
      throw Error('Unexpected ' + config.url)
    },
  })
  assert.equal(typeof releaseOld, 'function')
  const initial = nodes(view.root, 'el-table')[0].props.data[0].previews
  assert.equal(ticketCalls, 2, '两批同时发出，不等待第一批')
  assert.equal(initial[0].ticketPending, true)
  assert.equal(initial[200].ticketPending, false)
  assert.equal(initial[200].thumbnail, 'fast-thumb', '已完成批次立即可以显示')
  await input(nodes(view.root, 'el-radio-group')[0], 'submitted')
  await settle()
  releaseOld({ tickets: { 1: { thumbnail: 'old-thumb', file: 'old-file' } } })
  await settle()
  assert.equal(ticketCalls, 3)
  assert.equal(nodes(view.root, 'el-table')[0].props.data[0].previews[0].thumbnail, 'new-thumb')
})

for (const count of [0, 200, 201])
  test(`预览图：${count}张按200张上限签发，重复ID只请求一次`, async () => {
    const previews = Array.from({ length: count }, (_, index) => ({ id: index + 1 }))
    const view = await mountView('source/006-grading/web/AssignmentSubmissions.vue', {
      handler: async (config, body) => {
        if (config.url === '/assignments/1') return assignment()
        if (config.url.endsWith('/submissions'))
          return {
            rows: [row({ previews }), row({ id: 11, previews: previews.slice(0, 1) })],
            total: 2,
            page: 1,
            page_size: 50,
            counts: {},
            stats: {},
          }
        if (config.url === '/previews/view-ticket')
          return {
            tickets: Object.fromEntries(
              body.ids
                .slice(0, 200)
                .map((id) => [id, { thumbnail: `thumb-${id}`, file: `file-${id}` }]),
            ),
          }
        throw Error('Unexpected ' + config.url)
      },
    })
    const requests = view.requests.filter((request) => request.url === '/previews/view-ticket')
    assert.equal(requests.length, Math.ceil(count / 200))
    assert.ok(requests.every((request) => request.body.ids.length <= 200))
    assert.deepEqual(
      requests.flatMap((request) => request.body.ids),
      previews.map((preview) => preview.id),
    )
    for (const record of nodes(view.root, 'el-table')[0].props.data)
      for (const preview of record.previews) {
        assert.equal(preview.thumbnail, `thumb-${preview.id}`)
        assert.equal(preview.preview, `file-${preview.id}`)
      }
    assert.deepEqual(view.errors, [])
  })

test('批改页：当前页末份保存后，跨页下一份的图片只签发一次', async () => {
  let saved = false
  const next = row({ id: 11, api_base: '/submissions/11', name: '学生乙', previews: [{ id: 7 }] })
  const view = await mountView('source/006-grading/web/AssignmentSubmissions.vue', {
    route: { params: { id: '1' }, query: { filter: 'submitted' } },
    handler: (config) => {
      if (config.url === '/assignments/1') return assignment()
      if (config.url.endsWith('/grade')) {
        saved = true
        return { id: 10, success: true }
      }
      if (config.url.endsWith('/submissions')) {
        const rows = config.params?.page_size === 200 ? [next] : saved ? [] : [row()]
        return {
          rows: structuredClone(rows),
          total: rows.length,
          page: 1,
          page_size: config.params?.page_size || 50,
          counts: {},
          stats: {},
        }
      }
      if (config.url === '/previews/view-ticket')
        return { tickets: { 7: { thumbnail: '/thumb', preview: '/file' } } }
      throw Error('Unexpected ' + config.url)
    },
  })
  await click(button(view, '评分'))
  await input(nodes(view.root, 'el-input-number')[0], 80)
  await click(button(view, '保存并下一份待批改'))
  await waitFor(() => view.requests.some((request) => request.url === '/previews/view-ticket'))
  await settle()
  assert.equal(view.requests.filter((request) => request.url === '/previews/view-ticket').length, 1)
  assert.match(textOf(view.root), /学生乙/)
})
