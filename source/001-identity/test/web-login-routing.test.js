import {
  assert,
  guardCases,
  loadRouteGuard,
  mountView,
  saveSession,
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
