import {
  api,
  assert,
  assignment,
  button,
  click,
  failure,
  input,
  mountView,
  nodes,
  reactive,
  settle,
  student,
  test,
  textOf,
} from '../../_shared/test/_support/business-interactions.js'

test('提交页：覆盖确认取消不上传，网络失败保留草稿且可重试', async () => {
  let cancelled = true,
    confirmations = 0,
    failed = true
  const view = await student({
    saved: {
      file_name: 'old.txt',
      content: '旧答案',
      submit_count: 1,
      status: 'submitted',
    },
    confirm: async () => {
      confirmations++
      if (cancelled) throw Error('cancel')
    },
    run: async () => {
      if (failed) throw failure('网络中断')
      return {
        receipt_no: 'R-retry',
        file_name: 'work.txt',
        is_late: 1,
        preview_count: 2,
      }
    },
  })
  await click(button(view, '修改提交'))
  await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
  await input(nodes(view.root, 'el-input')[0], '修订答案')
  await click(button(view, '确认提交修改'))
  assert.equal(view.calls.length, 0)
  cancelled = false
  await click(button(view, '确认提交修改'))
  assert.equal(button(view, '请按上方提示处理').props.loading, false)
  assert.equal(nodes(view.root, 'el-input')[0].props.modelValue, '修订答案')
  assert.match(textOf(view.root), /网络中断/)
  assert.match(textOf(view.root), /问题编号/)
  failed = false
  await click(button(view, '按当前内容重试'))
  assert.equal(view.calls.length, 2)
  assert.equal(view.calls[1].baseVersion, 1)
  assert.equal(view.calls[1].clientReference, view.calls[0].clientReference)
  const checks = view.requests.filter(({ url }) => url.endsWith('/submission-check'))
  assert.equal(checks.length, 2)
  for (const [index, request] of checks.entries()) {
    const upload = view.calls[index]
    assert.deepEqual(request.body.metadata, upload.metadata)
    assert.equal(request.body.base_version, upload.baseVersion)
    assert.deepEqual(request.body.files, [{ role: 'source', name: 'work.txt', size: 2 }])
  }
  assert.equal(confirmations, 2, '同一内容重试不重复弹确认框')
  assert.match(textOf(view.root), /提交回执：R-retry/)
  assert.match(textOf(view.root), /迟交work.txt · 预览图 2 张/)
  assert.ok(button(view, '查看提交历史'))
})

test('提交页：切换作业且新页面加载缓慢时，旧草稿不会写入新作业', async (t) => {
  const route = reactive({ params: { id: '1' } })
  let updateGuard, releaseNextPage
  const view = await mountView('source/005-submissions/web/StudentSubmit.vue', {
    dependencies: {
      'vue-router': {
        useRoute: () => route,
        useRouter: () => ({ push() {} }),
        onBeforeRouteLeave() {},
        onBeforeRouteUpdate: (guard) => {
          updateGuard = guard
        },
      },
    },
    handler: async (config) => {
      if (config.url === '/assignments/1/student-page')
        return {
          assignment: assignment(),
          context: { can_submit: true },
          submission: null,
        }
      if (config.url === '/assignments/2/student-page')
        return new Promise((resolve) => {
          releaseNextPage = () =>
            resolve({
              assignment: assignment({ id: 2 }),
              context: { can_submit: true },
              submission: null,
            })
        })
      throw Error('Unexpected request ' + config.url)
    },
  })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  window.setTimeout = setTimeout
  try {
    await input(nodes(view.root, 'el-input')[0], '只属于第一份作业的答案')
    assert.equal(await updateGuard({ params: { id: '2' } }, { params: { id: '1' } }), true)
    route.params.id = '2'
    await settle()
    assert.equal(typeof releaseNextPage, 'function')
    assert.equal(await updateGuard({ params: { id: '3' } }, { params: { id: '2' } }), true)
    t.mock.timers.tick(400)
    assert.equal(
      JSON.parse(sessionStorage.getItem('draft:submission:guest:1')).answers.legacy,
      '只属于第一份作业的答案',
    )
    assert.equal(sessionStorage.getItem('draft:submission:guest:2'), null)
    releaseNextPage()
    await settle()
    assert.equal(nodes(view.root, 'el-input')[0].props.modelValue, '')
  } finally {
    view.dispose()
    t.mock.timers.reset()
  }
})

test('提交页：必答题恢复失败保留草稿，重试成功后才应用新页面状态', async (t) => {
  let attempts = 0
  const draft = '旧版自由文本草稿'
  const post = api.post.bind(api)
  t.mock.method(api, 'post', async (url, body, options) => {
    if (!url.endsWith('/answer-view')) return post(url, body, options)
    attempts++
    if (attempts === 1) throw failure('恢复答案失败')
    assert.equal(body.content, draft)
    return {
      data: { answer_values: attempts === 2 ? null : { q1: '已写文字' } },
    }
  })
  const view = await mountView('source/005-submissions/web/StudentSubmit.vue', {
    handler: async (config) => {
      if (config.url.endsWith('/student-page')) {
        sessionStorage.setItem('draft:submission:guest:1', draft)
        return {
          assignment: assignment({
            required_questions: [{ id: 'q1', title: '题目' }],
          }),
          context: { can_submit: true },
          submission: null,
        }
      }
      throw Error('Unexpected request ' + config.url)
    },
  })
  try {
    assert.ok(nodes(view.root, 'el-alert').some(({ props }) => props.title === '恢复答案失败'))
    assert.doesNotMatch(textOf(view.root), /设计作业/)
    await click(button(view, '重试'))
    assert.ok(
      nodes(view.root, 'el-alert').some(({ props }) =>
        props.title?.includes('必答题答案返回格式异常'),
      ),
    )
    assert.equal(sessionStorage.getItem('draft:submission:guest:1'), draft)
    await click(button(view, '重试'))
    assert.match(textOf(view.root), /设计作业/)
    assert.equal(sessionStorage.getItem('draft:submission:guest:1'), draft)
  } finally {
    view.dispose()
  }
})

test('恢复后取消保留查询，只有原会话明确未知且人工核对后才解除', async () => {
  let state = 'uploading',
    confirmations = 0
  const view = await student({
    confirm: async (message, title) => {
      if (title !== '核对提交记录') return
      assert.match(message, /没有提交记录/)
      if (++confirmations === 1) throw Error('cancel')
    },
    run: async (args) => {
      if (args.resumeSession) throw Object.assign(Error('取消'), { code: 'UPLOAD_CANCELLED' })
      args.onSaving({ sessionId: 'old-session', reference: args.clientReference, signature: 'abc' })
      throw failure('回执未收到')
    },
  })
  view.upload.queryResult = async ({ sessionId }) => {
    assert.equal(sessionId, 'old-session')
    return { state }
  }
  try {
    await input(nodes(view.root, 'el-input')[0], '原答案')
    await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
    await click(button(view, '确认提交'))
    await click(button(view, '查询服务器结果'))
    await click(button(view, '确认提交'))
    assert.match(textOf(view.root), /确认取消是否已生效/)
    state = 'processing'
    await click(button(view, '查询服务器结果'))
    assert.doesNotMatch(textOf(view.root), /核对提交记录/)
    state = 'unknown'
    await click(button(view, '查询服务器结果'))
    await click(button(view, '核对提交记录'))
    assert.ok(button(view, '查询服务器结果'))
    await click(button(view, '核对提交记录'))
    assert.equal(confirmations, 2)
    assert.ok(button(view, '确认提交'))
    assert.equal(view.calls.length, 2)
    assert.equal(nodes(view.root, 'el-input')[0].props.modelValue, '原答案')
  } finally {
    view.dispose()
  }
})

test('[core-07] 回执丢失后只查询原会话，不重新经提交预检或上传', async () => {
  let view
  view = await student({
    run: async () => {
      view.upload.phase.value = 'uncertain'
      throw failure('回执未收到')
    },
  })
  const queries = []
  view.upload.queryResult = async (query) => {
    queries.push(query)
    return queries.length === 1
      ? { state: 'processing' }
      : { state: 'succeeded', result: { id: 1, receipt_no: 'R-recovered' } }
  }
  try {
    await input(nodes(view.root, 'el-input')[0], '我要提交的答案')
    await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
    await click(button(view, '确认提交'))
    await click(button(view, '查询服务器结果'))
    assert.match(textOf(view.root), /服务器仍在处理/)
    await click(button(view, '查询服务器结果'))
    assert.match(textOf(view.root), /R-recovered/)
    assert.equal(view.calls.length, 1)
    assert.equal(view.requests.filter(({ url }) => url.endsWith('/submission-check')).length, 1)
    assert.deepEqual(
      queries,
      Array(2).fill({
        assignmentId: '1',
        reference: view.calls[0].clientReference,
      }),
    )
  } finally {
    view.dispose()
  }
})
