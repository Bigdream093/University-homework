import {
  assert,
  course,
  findNodes,
  mountView,
  settle,
  test,
  textOf,
} from '../../_app/test/web/helpers/frontend-regressions.js'

test('教师课程列表重试后显示两种课程卡片，无课程时显示空态', async () => {
  const emptyView = await mountView('source/002-courses/web/TchCourses.vue')
  assert.match(textOf(emptyView.root), /还没有课程/)
  emptyView.dispose()

  let attempts = 0
  const view = await mountView('source/002-courses/web/TchCourses.vue', {
    response: (config) => {
      assert.equal(config.url, '/courses')
      if (++attempts === 1) {
        throw { config, response: { status: 500, data: { message: '课程暂时无法加载' } } }
      }
      return [course, { ...course, id: 8, course_type: 'temporary', description: '期末收交说明' }]
    },
  })
  assert.equal(findNodes(view.root, 'el-alert')[0]?.props.title, '课程暂时无法加载')
  assert.equal(findNodes(view.root, 'article').length, 0)
  const retry = findNodes(view.root, 'el-button').find((node) => textOf(node).trim() === '重试')
  await retry.props.onClick()
  await settle()
  assert.equal(attempts, 2)
  assert.equal(findNodes(view.root, 'el-alert').length, 0)
  const [regular, temporary] = findNodes(view.root, 'article')
  assert.match(textOf(regular), /规划设计/)
  assert.match(textOf(regular), /日常教学/)
  assert.ok(findNodes(regular, 'div').some((node) => node.props.title === '最近截止作业'))
  assert.ok(
    findNodes(regular, 'router-link').some((node) => node.props.to === '/teacher/courses/7'),
  )
  assert.match(textOf(temporary), /作业发布/)
  assert.doesNotMatch(textOf(temporary), /期末收交说明/)
  for (const card of [regular, temporary]) {
    const content = textOf(card)
    for (const label of ['2026 秋季', '2学生', '23未交数', '3未批改'])
      assert.ok(content.includes(label), label)
    assert.doesNotMatch(content, /23\/25/)
  }
  const reviews = findNodes(temporary, 'router-link').find(
    (node) => node.props.to.path === '/teacher/reviews',
  )
  assert.deepEqual(reviews.props.to.query, { course_id: '8' })
})

test('教师：往期课程按名称折叠，按学期排序并在清空搜索后恢复展开状态', async () => {
  const view = await mountView('source/002-courses/web/TchCourses.vue', {
    response: [
      { ...course, id: 7, status: 'archived', semester: '' },
      { ...course, id: 8, status: 'archived', semester: '2026 春季' },
      { ...course, id: 9, status: 'archived', semester: '2026 秋季' },
      { ...course, id: 10, status: 'archived', name: '城市调研', semester: '2025 秋季' },
    ],
  })
  findNodes(view.root, 'el-radio-group')[0].props['onUpdate:modelValue']('archived')
  await settle()
  assert.deepEqual(
    view.errors.map((error) => error.message),
    [],
  )
  const toggles = () =>
    findNodes(view.root, 'button').filter((node) => node.props.class === 'archive-group-toggle')
  const editions = () => findNodes(view.root, 'router-link').map((link) => link.props.to)
  assert.deepEqual(
    toggles().map((node) => node.props['aria-expanded']),
    [false, false],
  )
  assert.deepEqual(editions(), [])
  toggles()[0].props.onClick()
  await settle()
  assert.deepEqual(editions(), ['/teacher/courses/9', '/teacher/courses/8', '/teacher/courses/7'])
  assert.match(textOf(view.root), /未标注学期/)
  const search = findNodes(view.root, 'el-input').find(
    (node) => node.props['aria-label'] === '搜索往期课程',
  )
  search.props['onUpdate:modelValue']('城市')
  await settle()
  assert.deepEqual(editions(), ['/teacher/courses/10'])
  search.props['onUpdate:modelValue']('')
  await settle()
  assert.deepEqual(
    toggles().map((node) => node.props['aria-expanded']),
    [true, false],
  )
})

test('教师建课校验学期，日常教学刷新列表，作业发布进入新课', async () => {
  for (const type of ['regular', 'temporary']) {
    const createdCourse = { id: 12, name: '城市空间设计', semester: '2027 春季', status: 'active' }
    let created = false
    const view = await mountView('source/002-courses/web/TchCourses.vue', {
      response: ({ method }) => {
        if (method === 'post') {
          created = true
          return createdCourse
        }
        return created ? [createdCourse] : []
      },
    })
    try {
      const button = (label) =>
        findNodes(view.root, 'el-button').find((node) => textOf(node).trim() === label)
      await button('新建课程').props.onClick()
      await settle()
      assert.deepEqual(
        findNodes(view.root, 'el-option').map((node) => node.props.label),
        ['春季', '秋季'],
      )
      const [name, year, code] = findNodes(view.root, 'el-input')
      name.props['onUpdate:modelValue'](createdCourse.name)
      year.props['onUpdate:modelValue']('2027')
      code.props['onUpdate:modelValue']('PLAN301')
      const purpose = findNodes(view.root, 'el-radio-group').find(
        (node) => node.props['aria-label'] === '课程用途',
      )
      assert.equal(purpose.props.modelValue, 'regular')
      if (type === 'temporary') purpose.props['onUpdate:modelValue'](type)
      await settle()
      await button('创建课程').props.onClick()
      await settle()
      assert.ok(view.messages.some(({ text }) => text === '请选择春季或秋季'))
      assert.ok(!view.requests.some(({ method }) => method === 'post'))

      findNodes(view.root, 'el-select')[0].props['onUpdate:modelValue']('春季')
      await settle()
      await button('创建课程').props.onClick()
      await settle()
      const posted = view.requests.find(({ method }) => method === 'post')
      assert.equal(posted.url, '/courses')
      assert.deepEqual(JSON.parse(posted.data), {
        name: createdCourse.name,
        code: 'PLAN301',
        semester: createdCourse.semester,
        ...(type === 'temporary' ? { course_type: type } : {}),
      })

      if (type === 'temporary') {
        assert.deepEqual(view.navigations, ['/teacher/courses/12'])
      } else {
        assert.deepEqual(view.navigations, [])
        assert.equal(
          view.requests.filter(({ method, url }) => method === 'get' && url === '/courses').length,
          2,
        )
        assert.match(textOf(view.root), /城市空间设计/)
      }
    } finally {
      view.dispose()
    }
  }
})

test('教师：从往期课程新建也按年份和季节拼装新学期', async () => {
  const view = await mountView('source/002-courses/web/TchCourses.vue', {
    response: [{ ...course, id: 9, status: 'archived' }],
  })
  const openCopyButton = findNodes(view.root, 'el-button').find(
    (node) => textOf(node).trim() === '从往期课程新建',
  )
  await openCopyButton.props.onClick()
  await settle()
  const selects = findNodes(view.root, 'el-select'),
    inputs = findNodes(view.root, 'el-input')
  selects[0].props['onUpdate:modelValue'](9)
  inputs[0].props['onUpdate:modelValue']('城市空间设计（新一届）')
  inputs[1].props['onUpdate:modelValue']('2027')
  selects[1].props['onUpdate:modelValue']('秋季')
  await settle()
  const copyButton = findNodes(view.root, 'el-button').find(
    (node) => textOf(node).trim() === '创建课程',
  )
  await copyButton.props.onClick()
  await settle()
  const copied = view.requests.find((item) => item.url === '/courses/9/copy')
  assert.deepEqual(JSON.parse(copied.data), {
    source_id: 9,
    name: '城市空间设计（新一届）',
    semester: '2027 秋季',
  })
})
