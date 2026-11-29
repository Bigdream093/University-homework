import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as Vue from 'vue'
import api from '../../../web/src/shared/base/api/apiRequest.js'
import { readSession, readToken, restoreSession, saveSession } from '../../../web/src/shared/base/session/userSession.js'
import {
  mountView as mountComponent,
  nodes as findNodes,
  textOf,
  settle,
} from '../helpers/view-harness.js'

// 复用现有渲染器；登录专用的宿主环境留在本测试中。
const originalGlobals = new Map(
  ['navigator', 'location'].map((name) => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ]),
)
afterEach(() => {
  for (const [name, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete globalThis[name]
  }
})

async function mountView(
  relativePath,
  { response = [], userAgent = '', query = {}, failure, desktopBridge } = {},
) {
  const requests = [],
    navigations = []
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent } })
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: {
      pathname: '/login',
      assign: (target) => navigations.push(target),
    },
  })
  const view = await mountComponent(relativePath.replace('../../../web/src/', ''), {
    desktopBridge,
    handler: async (config) => {
      requests.push(config)
      if (failure) {
        const response = typeof failure === 'string'
          ? { status: 401, data: { message: failure } }
          : failure
        throw { config, response }
      }
      return typeof response === 'function' ? response(config) : response
    },
    dependencies: {
      'vue-router': {
        useRouter: () => ({ push: (target) => navigations.push(target) }),
        useRoute: () => ({ query }),
      },
      'useUpload.js': {
        newRequestId: () => 'test-request',
        intentSignature: JSON.stringify,
      },
      'useRefresh.js': { useRefresh: (load) => Vue.onMounted(load) },
    },
  })
  return { ...view, requests, navigations }
}

async function submitLogin(view) {
  const inputs = findNodes(view.root, 'el-input')
  inputs[0].props['onUpdate:modelValue']('20260001')
  inputs[1].props['onUpdate:modelValue']('123456')
  await Vue.nextTick()
  await findNodes(view.root, 'el-form')[0].props.onSubmit({ preventDefault() {} })
  await settle()
}

const course = {
  id: 7,
  name: '规划设计',
  code: 'PLAN',
  status: 'active',
  semester: '2026 秋季',
  student_count: 2,
  assignment_count: 3,
  latest_assignment_id: 9,
  latest_assignment_title: '最近截止作业',
  latest_work_mode: 'group',
  latest_expected_count: 25,
  latest_unsubmitted_count: 23,
  pending_review_count: 3,
}

test('教师：非空课程列表显示学期和统计', async () => {
  const view = await mountView('../../../web/src/modules/courses/TchCourses.vue', { response: [course] })
  assert.deepEqual(
    view.errors.map((error) => error.message),
    [],
  )
  assert.match(textOf(view.root), /规划设计/)
  assert.match(textOf(view.root), /23未交数/)
  assert.doesNotMatch(textOf(view.root), /23\/25/)
  assert.match(textOf(view.root), /未交数/)
  assert.ok(findNodes(view.root, 'div').some((node) => node.props.title === '最近截止作业'))
  assert.match(textOf(view.root), /未批改/)
  assert.match(textOf(view.root), /2026 秋季/)
  assert.match(textOf(view.root), /日常教学/)
  assert.ok(findNodes(view.root, 'router-link').some((node) => node.props.to === '/teacher/courses/7'))
})

test('教师：空列表正常显示空态', async () => {
  const view = await mountView('../../../web/src/modules/courses/TchCourses.vue')
  assert.deepEqual(view.errors, [])
  assert.match(textOf(view.root), /还没有课程/)
})

test('教师：作业发布课程卡片显示学期和作业统计，省略课程说明', async () => {
  const view = await mountView('../../../web/src/modules/courses/TchCourses.vue', {
    response: [{ ...course, course_type: 'temporary', description: '期末收交说明' }],
  })
  const card = findNodes(view.root, 'article')[0]
  const content = textOf(card)
  for (const label of ['作业发布', '2026 秋季', '2学生', '23未交数', '3未批改'])
    assert.ok(content.includes(label), label)
  assert.doesNotMatch(content, /期末收交说明/)
  const reviews = findNodes(card, 'router-link').find((node) => node.props.to.path === '/teacher/reviews')
  assert.deepEqual(reviews.props.to.query, { course_id: '7' })
})

test('教师：往期课程按名称折叠，按学期排序并在清空搜索后恢复展开状态', async () => {
  const view = await mountView('../../../web/src/modules/courses/TchCourses.vue', {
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
  const toggles = () => findNodes(view.root, 'button').filter(
    (node) => node.props.class === 'archive-group-toggle',
  )
  const editions = () => findNodes(view.root, 'router-link').map((link) => link.props.to)
  assert.deepEqual(toggles().map((node) => node.props['aria-expanded']), [false, false])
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
  assert.deepEqual(toggles().map((node) => node.props['aria-expanded']), [true, false])
})

test('教师：新建课程必须选择季节，并提交拼装后的学期', async () => {
  const view = await mountView('../../../web/src/modules/courses/TchCourses.vue', { response: [] })
  const openButton = findNodes(view.root, 'el-button').find(
    (node) => textOf(node).trim() === '新建课程',
  )
  await openButton.props.onClick()
  await settle()
  assert.deepEqual(
    findNodes(view.root, 'el-option').map((node) => node.props.label),
    ['春季', '秋季'],
  )
  const inputs = findNodes(view.root, 'el-input'),
    createButton = findNodes(view.root, 'el-button').find(
      (node) => textOf(node).trim() === '创建课程',
    )
  inputs[0].props['onUpdate:modelValue']('城市空间设计')
  await settle()
  await createButton.props.onClick()
  await settle()
  assert.ok(view.messages.some((item) => item.text === '请选择春季或秋季'))
  assert.equal(view.requests.some((item) => item.url === '/courses' && item.method === 'post'), false)

  inputs[1].props['onUpdate:modelValue']('2027')
  findNodes(view.root, 'el-select')[0].props['onUpdate:modelValue']('春季')
  await settle()
  await createButton.props.onClick()
  await settle()
  const created = view.requests.find((item) => item.url === '/courses' && item.method === 'post')
  assert.deepEqual(JSON.parse(created.data), {
    name: '城市空间设计',
    code: '',
    semester: '2027 春季',
  })
})

test('教师：切换为作业发布时保留课程设置，并同样校验学期', async () => {
  const view = await mountView('../../../web/src/modules/courses/TchCourses.vue', {
    response: (config) => config.method === 'post' ? { id: 12 } : [],
  })
  findNodes(view.root, 'el-button')
    .find((node) => textOf(node).trim() === '新建课程').props.onClick()
  await settle()
  const purpose = findNodes(view.root, 'el-radio-group').find(
    (node) => node.props['aria-label'] === '课程用途',
  )
  assert.equal(purpose.props.modelValue, 'regular')
  const [name, year, code] = findNodes(view.root, 'el-input')
  name.props['onUpdate:modelValue']('期末工作坊')
  year.props['onUpdate:modelValue']('2027')
  code.props['onUpdate:modelValue']('PLAN301')
  purpose.props['onUpdate:modelValue']('temporary')
  await settle()
  assert.equal(findNodes(view.root, 'el-input').length, 3)
  assert.doesNotMatch(textOf(view.root), /课程说明/)
  const createButton = findNodes(view.root, 'el-button').find(
    (node) => textOf(node).trim() === '创建课程',
  )
  await createButton.props.onClick()
  assert.ok(view.messages.some((item) => item.text === '请选择春季或秋季'))
  assert.ok(!view.requests.some((item) => item.url === '/courses' && item.method === 'post'))
  findNodes(view.root, 'el-select')[0].props['onUpdate:modelValue']('秋季')
  await settle()
  await createButton.props.onClick()
  const created = view.requests.find((item) => item.url === '/courses' && item.method === 'post')
  assert.deepEqual(JSON.parse(created.data), {
    name: '期末工作坊',
    code: 'PLAN301',
    semester: '2027 秋季',
    course_type: 'temporary',
  })
  assert.deepEqual(view.navigations, ['/teacher/courses/12'])
})

test('学生：课程列表展示课程名称和学期，不展示课程用途', async () => {
  const view = await mountView('../../../web/src/modules/courses/StuCourses.vue', {
    response: [
      { ...course, description: '历史课程说明' },
      { ...course, id: 12, name: '期末工作坊', course_type: 'temporary', semester: '' },
    ],
  })
  const content = textOf(view.root)
  assert.match(content, /期末工作坊/)
  assert.match(content, /2026 秋季/)
  assert.doesNotMatch(content, /日常教学|作业发布|临时课程|历史课程说明|点击查看课程作业/)
})

test('教师：从往期课程新建也按年份和季节拼装新学期', async () => {
  const view = await mountView('../../../web/src/modules/courses/TchCourses.vue', {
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

test('学生登录：使用初始密码直接进入课程页', async () => {
  const user = { id: 2, role: 'student' }
  const view = await mountView('../../../web/src/modules/identity/LoginView.vue', {
    userAgent: 'KexuStudent/1.3.2',
    response: { token: 'student-token', user },
  })
  await submitLogin(view)
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.messages, [])
  assert.equal(view.requests[0].url, '/auth/login')
  assert.deepEqual(JSON.parse(view.requests[0].data), {
    username: '20260001',
    password: '123456',
  })
  assert.equal(readToken(), 'student-token')
  assert.deepEqual(readSession()?.user ?? null, user)
  assert.deepEqual(view.navigations, ['/student/courses'])
  assert.equal(findNodes(view.root, 'el-button')[0].props.loading, false)
})

test('学生登录：错误密码显示服务端错误，不保存会话、不跳转', async () => {
  const view = await mountView('../../../web/src/modules/identity/LoginView.vue', { failure: '账号或密码错误' })
  await submitLogin(view)
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.messages, [{ level: 'error', text: '账号或密码错误' }])
  assert.equal(readToken(), '')
  assert.equal(readSession()?.user ?? null, null)
  assert.deepEqual(view.navigations, [])
  assert.equal(findNodes(view.root, 'el-button')[0].props.loading, false)
})

for (const delay of [1, 119, 120, 900]) {
  test('登录限流：等待 ' + delay + ' 秒时的按钮和提交限制', async (t) => {
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    const longWait = delay >= 120
    const addressLimit = delay === 900
    const view = await mountView('../../../web/src/modules/identity/LoginView.vue', {
      failure: {
        status: addressLimit ? 429 : 401,
        data: {
          message: addressLimit ? '尝试过于频繁' : '账号或密码错误',
          accountRetryAfter: addressLimit ? 0 : delay,
          addressRetryAfter: addressLimit ? delay : 0,
        },
      },
    })
    let tick
    window.setInterval = (callback) => {
      tick = callback
      return 1
    }
    await submitLogin(view)
    const button = () => findNodes(view.root, 'el-button')[0]
    assert.equal(button().props.disabled, longWait)
    assert.match(textOf(button()), addressLimit ? /15:00 后可重试/ : longWait ? /02:00 后可重试/ : /进入墨痕/)
    assert.equal(textOf(view.root).includes('请等倒计时结束后再试'), longWait)
    assert.deepEqual(view.messages, longWait ? [] : [{ level: 'error', text: '账号或密码错误' }])
    await submitLogin(view)
    assert.equal(view.requests.length, 1)
    if (longWait) {
      now += 1000
      tick()
      await Vue.nextTick()
      assert.match(textOf(button()), addressLimit ? /14:59 后可重试/ : /01:59 后可重试/)
    }
    const [username] = findNodes(view.root, 'el-input')
    username.props['onUpdate:modelValue']('another-account')
    await Vue.nextTick()
    assert.equal(button().props.disabled, addressLimit)
    username.props['onUpdate:modelValue']('20260001')
    now += delay * 1000
    tick()
    await Vue.nextTick()
    assert.equal(button().props.disabled, false)
    assert.match(textOf(button()), /进入墨痕/)
    await submitLogin(view)
    assert.equal(view.requests.length, 2)
  })
}

for (const [userAgent, role] of [
  ['KexuStudent/1.3.2', 'teacher'],
  ['KexuTeacher/1.3.2', 'student'],
]) {
  test(`统一登录：${userAgent} 接受 ${role} 账号`, async () => {
    const view = await mountView('../../../web/src/modules/identity/LoginView.vue', {
      userAgent,
      response: { token: 'token', user: { id: 2, role } },
    })
    await submitLogin(view)
    assert.equal(readSession()?.user.role, role)
    assert.equal(readToken(), 'token')
    assert.deepEqual(view.messages, [])
    assert.deepEqual(view.navigations, [`/${role}/courses`])
  })
}

test('统一登录：无角色标识的桌面端可读取、保存和清除凭据', async () => {
  let credentials = { username: 'teacher', password: 'old-password' }
  const view = await mountView('../../../web/src/modules/identity/LoginView.vue', {
    response: { token: 'token', user: { id: 2, role: 'student', username: '20260001' } },
    desktopBridge: {
      getSavedCredentials: async () => ({ available: true, credentials }),
      saveCredentials: async (value) => { credentials = value },
      clearCredentials: async () => { credentials = null },
    },
  })
  await settle()
  assert.deepEqual(findNodes(view.root, 'el-input').map((node) => node.props.modelValue), [
    'teacher',
    'old-password',
  ])
  assert.equal(findNodes(view.root, 'el-checkbox').length, 1)
  await submitLogin(view)
  assert.deepEqual(credentials, { username: '20260001', password: '123456', remember: true })
  const clear = findNodes(view.root, 'el-button').find((node) =>
    textOf(node).includes('清除已保存密码'),
  )
  await clear.props.onClick()
  assert.equal(credentials, null)
})

test('学生：登录落地页加载并展示课程，无渲染异常', async () => {
  const view = await mountView('../../../web/src/modules/courses/StuCourses.vue', { response: [course] })
  assert.deepEqual(view.errors, [])
  assert.equal(view.requests[0].url, '/my/courses')
  assert.match(textOf(view.root), /规划设计/)
  const link = findNodes(view.root, 'router-link').find((node) => node.props.to === '/student/courses/7')
  assert.ok(findNodes(link, 'div').some((node) => node.props.class === 'course-card-header'))
  assert.match(textOf(link), /3 项进行中作业/)
  assert.match(textOf(link), /无通知/)
  assert.match(textOf(link), /进入课程/)
})

for (const redirect of [
  '/student/courses/7',
  '//outside.example',
  '/login',
  'https://outside.example',
]) {
  test(`登录跳转：${redirect}`, async () => {
    const view = await mountView('../../../web/src/modules/identity/LoginView.vue', {
      query: { redirect },
      response: { token: 'token', user: { id: 2, role: 'student' } },
    })
    await submitLogin(view)
    assert.deepEqual(view.errors, [])
    assert.deepEqual(view.navigations, [
      redirect === '/student/courses/7' ? redirect : '/student/courses',
    ])
  })
}

test('教师登录：正确角色跳转教师课程页', async () => {
  const view = await mountView('../../../web/src/modules/identity/LoginView.vue', {
    userAgent: 'KexuTeacher/1.3.2',
    response: { token: 'token', user: { id: 2, role: 'teacher' } },
  })
  await submitLogin(view)
  assert.deepEqual(view.messages, [])
  assert.deepEqual(view.navigations, ['/teacher/courses'])
})

for (const viewPath of ['modules/courses/TchCourses', 'modules/courses/StuCourses']) {
  test(`${viewPath}：课程请求失败显示错误且无渲染崩溃`, async () => {
    const view = await mountView(`../../web/src/${viewPath}.vue`, { failure: '登录状态已失效' })
    assert.deepEqual(view.errors, [])
    if (viewPath.endsWith('/StuCourses')) {
      const alerts = findNodes(view.root, 'el-alert')
      assert.equal(alerts.length, 1)
      assert.equal(alerts[0].props.title, '登录状态已失效')
    } else {
      const alert = findNodes(view.root, 'el-alert')[0]
      assert.equal(alert?.props.title, '登录状态已失效')
      assert.equal(
        findNodes(view.root, 'el-button').some((node) => textOf(node).trim() === '重试'),
        true,
      )
    }
    assert.equal(findNodes(view.root, 'article').length, 0)
  })
}

test('学生课程列表只显示进行中的课程', async () => {
  const view = await mountView('../../../web/src/modules/courses/StuCourses.vue', {
    response: [course, { ...course, id: 8, status: 'archived' }],
  })
  const cards = findNodes(view.root, 'router-link')
  assert.equal(cards.length, 1)
  assert.equal(cards[0].props.to, '/student/courses/7')
  assert.equal(findNodes(view.root, 'el-radio-group').length, 0)
  assert.doesNotMatch(textOf(view.root), /往期课程/)
  assert.doesNotMatch(textOf(view.root), /邀请码/)
  assert.deepEqual(view.errors, [])
})

test('学生课程列表仅有已归档课程时显示进行中课程为空', async () => {
  const view = await mountView('../../../web/src/modules/courses/StuCourses.vue', {
    response: [{ ...course, status: 'archived' }],
  })
  assert.equal(findNodes(view.root, 'router-link').length, 0)
  assert.match(textOf(view.root), /暂无进行中的课程/)
  assert.deepEqual(view.errors, [])
})

for (const matchingPasswords of [false, true]) {
  test(`改密：确认密码${matchingPasswords ? '一致' : '不一致'}`, async () => {
    const view = await mountView('../../../web/src/modules/identity/ChangePasswordView.vue', {
      query: { redirect: '/student/courses/7' },
      response: {},
    })
    saveSession('token', { id: 2, role: 'student' })
    const inputs = findNodes(view.root, 'el-input')
    for (const [index, value] of [
      '123456',
      'new-password',
      matchingPasswords ? 'new-password' : 'different',
    ].entries()) {
      inputs[index].props['onUpdate:modelValue'](value)
    }
    await Vue.nextTick()
    await findNodes(view.root, 'el-button')[0].props.onClick()
    await settle()
    assert.deepEqual(view.errors, [])
    if (matchingPasswords) {
      assert.equal(view.requests[0].url, '/auth/password')
      assert.equal(view.requests[0].method, 'put')
      assert.equal(readSession()?.user ?? null, null)
      assert.equal(readToken(), '')
      assert.deepEqual(view.navigations, [
        { path: '/login', query: { redirect: '/student/courses/7' } },
      ])
    } else {
      assert.equal(view.requests.length, 0)
      assert.deepEqual(view.messages, [{ level: 'warning', text: '两次输入的新密码不一致' }])
      assert.equal(readToken(), 'token')
    }
  })
}

function loadRouteGuard() {
  let guard
  const source = readFileSync(new URL('../../../web/src/page-routes.js', import.meta.url), 'utf8')
    .replace(/^import .+$/gm, '')
    .replace('export default router', 'return router')
  new Function('createRouter', 'createWebHistory', 'LoginView', 'readSession', source)(
    () => ({
      beforeEach: (callback) => {
        guard = callback
      },
    }),
    () => ({}),
    {},
    readSession,
  )
  return guard
}

const guardCases = [
  { name: '匿名可访问登录页', user: null, path: '/login', meta: { public: true }, expected: true },
  {
    name: '匿名访问受保护页返回登录',
    user: null,
    path: '/student/courses',
    meta: { id: 2, role: 'student' },
    expected: { path: '/login', query: { redirect: '/student/courses' } },
  },
  {
    name: '学生禁止进入教师页',
    user: { id: 2, role: 'student' },
    path: '/teacher/courses',
    meta: { id: 2, role: 'teacher' },
    expected: '/student/courses',
  },
  {
    name: '教师禁止进入学生页',
    user: { id: 2, role: 'teacher' },
    path: '/student/courses',
    meta: { id: 2, role: 'student' },
    expected: '/teacher/courses',
  },
  {
    name: '已登录学生可主动改密',
    user: { id: 2, role: 'student' },
    path: '/password',
    meta: {},
    expected: undefined,
  },
  {
    name: '已有学生会话可访问课程',
    user: { id: 2, role: 'student' },
    path: '/student/courses',
    meta: { id: 2, role: 'student' },
    expected: undefined,
  },
]
for (const scenario of guardCases) {
  test(`路由守卫：${scenario.name}`, async () => {
    await mountView('../../../web/src/modules/identity/LoginView.vue')
    if (scenario.user) saveSession('token', scenario.user)
    assert.deepEqual(
      loadRouteGuard()({
        path: scenario.path,
        fullPath: scenario.path,
        meta: scenario.meta,
      }),
      scenario.expected,
    )
  })
}

test('会话：损坏的用户 JSON 清除会话，受保护页退回登录', async () => {
  await mountView('../../../web/src/modules/identity/LoginView.vue')
  localStorage.setItem('hw_user', '{broken')
  localStorage.setItem('hw_token', 'token')
  restoreSession()
  assert.equal(readSession()?.user ?? null, null)
  assert.equal(readToken(), '')
  assert.deepEqual(
    loadRouteGuard()({ path: '/student/courses', fullPath: '/student/courses', meta: {} }),
    { path: '/login', query: { redirect: '/student/courses' } },
  )
})

test('会话：启动时迁移旧键，刷新后从单条记录恢复', async () => {
  await mountView('../../../web/src/modules/identity/LoginView.vue')
  const user = { id: 2, role: 'student' }
  localStorage.setItem('hw_user', JSON.stringify(user))
  localStorage.setItem('hw_token', 'legacy-token')
  restoreSession()
  assert.equal(localStorage.getItem('hw_user'), null)
  assert.equal(localStorage.getItem('hw_token'), null)
  const saved = localStorage.getItem('hw_session')
  assert.deepEqual(JSON.parse(saved), { token: 'legacy-token', user })

  localStorage.removeItem('hw_session')
  restoreSession()
  assert.equal(readSession()?.user ?? null, null)
  localStorage.setItem('hw_session', saved)
  restoreSession()
  assert.equal(readToken(), 'legacy-token')
  assert.deepEqual(readSession()?.user ?? null, user)
})

