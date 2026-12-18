import {
  assert,
  button,
  click,
  input,
  mountView,
  nodes,
  settle,
  test,
  textOf,
} from '../../_shared/test/_support/business-interactions.js'

test('学生名单：手动添加请求处理中连续触发只发送一次', async () => {
  let finishAdd
  const view = await mountView('source/002-courses/web/members/CourseStuManage.vue', {
    props: {
      visible: true,
      courseId: 1,
      course: { id: 1, status: 'active' },
      students: [],
    },
    handler: async (config) => {
      if (config.url === '/courses/1/students' && config.method === 'post')
        return new Promise((resolve) => {
          finishAdd = resolve
        })
      throw Error('Unexpected request ' + config.url)
    },
  })
  await click(button(view, '手动添加'))
  await input(nodes(view.root, 'el-input')[0], '20269999')
  await input(nodes(view.root, 'el-input')[1], '新增学生')
  const add = button(view, '添加').props.onClick
  const first = add()
  await settle()
  const repeated = add()
  await settle()
  assert.equal(view.requests.filter((request) => request.method === 'post').length, 1)
  finishAdd({ message: '学生已加入课程' })
  await Promise.all([first, repeated])
})

test('取消退选不提交删除，Excel 导入反馈结果并刷新课程名单', async () => {
  const students = [{ id: 1, username: '20269998', name: '原有学生', status: 'active' }]
  let imported = false
  const view = await mountView('source/_shared/web/pages/TchCourseview.vue', {
    confirm: async () => {
      throw 'cancel'
    },
    dependencies: { 'useDraggableTabs.js': { useDraggableTabs: () => {} } },
    handler: async ({ url, method }) => {
      if (url === '/courses/1')
        return { id: 1, name: '名单测试课程', status: 'active', student_count: imported ? 2 : 1 }
      if (url === '/courses/1/students' && method === 'get')
        return imported
          ? [...students, { id: 2, username: '20269999', name: '导入学生', status: 'active' }]
          : students
      if (url === '/courses/1/assignments') return []
      if (url === '/courses/1/students/import' && method === 'post') {
        imported = true
        return { created: 1, joined: 1, duplicated: 2, failed: [{ row: 3, reason: '姓名为空' }] }
      }
      throw new Error('Unexpected request ' + url)
    },
  })
  await click(button(view, '学生名单'))
  await click(button(view, '退选并清理'))
  assert.deepEqual(
    view.requests.map(({ method }) => method),
    ['get', 'get', 'get'],
  )
  let uploadSucceeded = false
  await nodes(view.root, 'el-upload')[0].props['http-request']({
    file: new File(['workbook'], '名单.xlsx'),
    onSuccess() {
      uploadSucceeded = true
    },
    onError(error) {
      assert.fail(String(error))
    },
  })
  await settle()

  assert.equal(uploadSucceeded, true)
  const upload = view.requests.find(({ url }) => url === '/courses/1/students/import')
  assert.equal(upload.body.get('file').name, '名单.xlsx')
  assert.match(textOf(view.root), /加入课程1人.*跳过重复记录2条.*失败1行/)
  assert.match(textOf(view.root), /第 3 行 · 姓名为空/)
  assert.equal(view.requests.filter(({ url }) => url === '/courses/1/students').length, 2)
  assert.match(textOf(view.root), /导入学生/)
  const rosterStat = nodes(view.root, 'button').find((node) => /课程学生/.test(textOf(node)))
  assert.match(textOf(rosterStat), /2\s*课程学生/)
})

test('重置前核对姓名和学号，取消不提交，确认只提交一次', async () => {
  let approved = false
  let prompt
  const view = await mountView('source/002-courses/web/members/CourseStuManage.vue', {
    props: {
      visible: true,
      courseId: 1,
      course: { status: 'active' },
      students: [{ id: 8, username: '20260008', name: '李明', status: 'active' }],
    },
    confirm: async (message) => {
      prompt = message
      if (!approved) throw 'cancel'
    },
    handler: async () => ({ message: '密码已重置为 123456' }),
  })
  await click(button(view, '重置密码'))
  assert.match(prompt, /李明.*20260008.*123456/)
  assert.equal(view.requests.length, 0)
  approved = true
  await click(button(view, '重置密码'))
  assert.deepEqual(
    view.requests.map(({ method, url }) => [method, url]),
    [['post', '/students/8/reset-password']],
  )
})
