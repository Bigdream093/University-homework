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
          credentials: { username: savedUsername, password: 'old-password' },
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
  })
}
