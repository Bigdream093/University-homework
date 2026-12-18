import {
  assert,
  findNodes,
  guardCases,
  loadRouteGuard,
  mountView,
  readSession,
  saveSession,
  settle,
  textOf,
  submitLogin,
  test,
} from '../../_app/test/web/helpers/frontend-regressions.js'

for (const redirect of [
  '/student/courses/7',
  '//outside.example',
  '/login',
  'https://outside.example',
]) {
  test(`登录跳转：${redirect}`, async () => {
    const view = await mountView('source/001-identity/web/LoginView.vue', {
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

for (const scenario of guardCases) {
  test(`路由守卫：${scenario.name}`, async () => {
    await mountView('source/001-identity/web/LoginView.vue')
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

for (const [path, canonical] of [
  ['/LOGIN/', '/login'],
  ['/password/', '/password'],
]) {
  test('身份路由归一：' + path + '，保留查询参数和片段', async () => {
    const view = await mountView('source/001-identity/web/LoginView.vue')
    const query = { redirect: '/teacher/courses/7' }
    assert.deepEqual(loadRouteGuard()({ path, meta: {}, query, hash: '#section' }), {
      path: canonical,
      query,
      hash: '#section',
      replace: true,
    })
    view.dispose()
  })
}

test('Windows 登录页变体通过完整文档跳转进入规范地址', async () => {
  const view = await mountView('source/001-identity/web/LoginView.vue', { desktopBridge: {} })
  assert.equal(
    loadRouteGuard()({
      path: '/LOGIN/',
      meta: { public: true },
      query: { redirect: '/teacher/courses' },
      hash: '#help',
    }),
    false,
  )
  assert.deepEqual(view.documentNavigations, ['/login?redirect=%2Fteacher%2Fcourses#help'])
  assert.deepEqual(view.navigations, [])
  view.dispose()
})

for (const scenario of [
  { role: 'teacher', desktopBridge: {} },
  { role: 'student', desktopBridge: {} },
  { role: 'student' },
]) {
  test(
    '退出登录：' +
      scenario.role +
      (scenario.desktopBridge ? ' Windows 完整加载' : ' 浏览器页内跳转'),
    async () => {
      const view = await mountView('source/_app/web/src/App.vue', scenario)
      saveSession('fixture', { id: 1, name: '测试', role: scenario.role })
      await settle()
      const logout = findNodes(view.root, 'button').find(
        (button) => textOf(button).trim() === '退出',
      )
      assert.ok(logout)
      logout.props.onClick()
      assert.equal(readSession(), null)
      assert.deepEqual(view.documentNavigations, scenario.desktopBridge ? ['/login'] : [])
      assert.deepEqual(view.navigations, scenario.desktopBridge ? [] : ['/login'])
      view.dispose()
    },
  )
}
