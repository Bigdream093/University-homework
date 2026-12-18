import {
  Vue,
  assert,
  findNodes,
  mountView,
  readSession,
  readToken,
  saveSession,
  settle,
  test,
} from '../../_app/test/web/helpers/frontend-regressions.js'

for (const matchingPasswords of [false, true]) {
  test(`改密：确认密码${matchingPasswords ? '一致' : '不一致'}`, async () => {
    const view = await mountView('source/001-identity/web/ChangePasswordView.vue', {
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

for (const savedUsername of ['20260001', 'another-account']) {
  test(`桌面改密：已保存账号为 ${savedUsername}`, async () => {
    const writes = []
    const view = await mountView('source/001-identity/web/ChangePasswordView.vue', {
      response: {},
      desktopBridge: {
        getSavedCredentials: async () => ({
          available: true,
          credentials: { username: savedUsername },
        }),
        saveCredentials: async (credentials) => {
          writes.push(credentials)
        },
      },
    })
    const username = '20260001'
    saveSession('token', { id: 2, role: 'student', username })
    findNodes(view.root, 'el-input').forEach((input, index) => {
      input.props['onUpdate:modelValue'](index === 0 ? 'old-password' : 'new-password')
    })
    await Vue.nextTick()
    await findNodes(view.root, 'el-button')[0].props.onClick()
    assert.deepEqual(
      writes,
      savedUsername === username ? [{ username, password: 'new-password', remember: true }] : [],
    )
    assert.equal(readSession(), null)
    assert.deepEqual(view.documentNavigations, ['/login'])
  })
}

test('修改密码：5 位拦截，6 位可以提交', async () => {
  const view = await mountView('source/001-identity/web/ChangePasswordView.vue', { response: {} })
  saveSession('token', { id: 2, role: 'student' })
  for (const password of ['ab123', 'abc123']) {
    findNodes(view.root, 'el-input').forEach((input, index) => {
      input.props['onUpdate:modelValue'](index === 0 ? '123456' : password)
    })
    await Vue.nextTick()
    await findNodes(view.root, 'el-button')[0].props.onClick()
    await settle()
    assert.equal(view.requests.length, password.length === 5 ? 0 : 1)
  }
  assert.equal(view.messages[0].text, '新密码至少6位')
  view.dispose()
})

for (const behavior of ['unavailable', 'rejected']) {
  test('Windows 改密成功时本机凭据更新失败仍退出，提示留到新登录页：' + behavior, async () => {
    const view = await mountView('source/001-identity/web/ChangePasswordView.vue', {
      query: { redirect: '/student/courses/7' },
      response: {},
      desktopBridge: {
        getSavedCredentials: async () => ({
          available: true,
          credentials: { username: 'fixture' },
        }),
        saveCredentials: async () => {
          if (behavior === 'rejected') throw new Error('fixture storage unavailable')
          return { available: false }
        },
      },
    })
    saveSession('fixture-token', { id: 2, role: 'student', username: 'fixture' })
    findNodes(view.root, 'el-input').forEach((input, index) => {
      input.props['onUpdate:modelValue'](index === 0 ? 'old-password' : 'new-password')
    })
    await Vue.nextTick()
    await findNodes(view.root, 'el-button')[0].props.onClick()
    assert.equal(readSession(), null)
    assert.deepEqual(view.documentNavigations, ['/login?redirect=%2Fstudent%2Fcourses%2F7'])
    assert.equal(
      sessionStorage.getItem('course-assistant.password-change-notice'),
      'local-update-failed',
    )
    view.dispose()
  })
}

test('登录页只显示一次本机凭据同步失败提示', async () => {
  const before = await mountView('source/001-identity/web/ChangePasswordView.vue')
  sessionStorage.setItem('course-assistant.password-change-notice', 'local-update-failed')
  const login = await mountView('source/001-identity/web/LoginView.vue', { resetStorage: false })
  await settle()
  assert.match(login.messages[0].text, /密码已修改.*手动输入新密码/)
  assert.equal(sessionStorage.getItem('course-assistant.password-change-notice'), null)
  login.dispose()
  before.dispose()
})
