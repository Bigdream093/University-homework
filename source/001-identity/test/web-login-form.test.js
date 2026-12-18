import {
  assert,
  findNodes,
  mountView,
  readSession,
  readToken,
  settle,
  submitLogin,
  test,
} from '../../_app/test/web/helpers/frontend-regressions.js'

const loginView = 'source/001-identity/web/LoginView.vue'

test('[core-01] 统一登录按账号真实角色跳转，与启动入口无关', async () => {
  for (const client of ['Teacher', 'Student']) {
    for (const role of ['teacher', 'student']) {
      const user = { id: 2, role }
      const view = await mountView(loginView, {
        userAgent: `Kexu${client}/1.3.2`,
        response: { token: 'token', user },
      })
      try {
        await submitLogin(view)
        assert.equal(view.requests[0].url, '/auth/login')
        assert.deepEqual(JSON.parse(view.requests[0].data), {
          username: '20260001',
          password: '123456',
        })
        assert.deepEqual(readSession(), { token: 'token', user })
        assert.deepEqual(view.navigations, [`/${role}/courses`])
        assert.deepEqual(view.errors, [])
        assert.deepEqual(view.messages, [])
        assert.equal(findNodes(view.root, 'el-button')[0].props.loading, false)
      } finally {
        view.dispose()
      }
    }
  }
})

test('登录：错误密码提示，保持未登录', async () => {
  const view = await mountView(loginView, { failure: '账号或密码错误' })
  await submitLogin(view)
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.messages, [{ level: 'error', text: '账号或密码错误' }])
  assert.equal(readToken(), '')
  assert.equal(readSession(), null)
  assert.deepEqual(view.navigations, [])
  assert.equal(findNodes(view.root, 'el-button')[0].props.loading, false)
})

test('登录：眼睛常显，仅切换手动输入的密码，清空后恢复隐藏', async () => {
  const view = await mountView(loginView)
  try {
    const passwordInput = () => findNodes(view.root, 'el-input')[1]
    const toggle = () =>
      findNodes(view.root, 'button').find((node) => node.props.class === 'password-toggle')
    assert.equal(passwordInput().props.type, 'password')
    assert.equal(toggle().props['aria-label'], '显示密码')
    assert.equal(toggle().props['aria-pressed'], false)
    assert.equal(toggle().props.disabled, true)
    await toggle().props.onClick({})
    await settle()
    assert.equal(passwordInput().props.type, 'password')

    passwordInput().props['onUpdate:modelValue']('fixture-password')
    await settle()
    assert.equal(toggle().props.disabled, false)
    await toggle().props.onClick({})
    await settle()
    assert.equal(passwordInput().props.type, 'text')
    assert.equal(passwordInput().props.modelValue, 'fixture-password')
    assert.equal(toggle().props['aria-label'], '隐藏密码')
    assert.equal(toggle().props['aria-pressed'], true)
    await toggle().props.onClick({})
    await settle()
    assert.equal(passwordInput().props.type, 'password')
    assert.equal(toggle().props['aria-label'], '显示密码')
    await toggle().props.onClick({})
    await settle()
    passwordInput().props['onUpdate:modelValue']('')
    await settle()
    assert.equal(passwordInput().props.type, 'password')
    assert.equal(toggle().props.disabled, true)
  } finally {
    view.dispose()
  }
})
