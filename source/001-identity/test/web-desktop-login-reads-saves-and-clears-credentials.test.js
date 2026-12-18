import {
  assert,
  findNodes,
  mountView,
  settle,
  submitLogin,
  test,
  textOf,
} from '../../_app/test/web/helpers/frontend-regressions.js'

test('统一登录：无角色标识的桌面端可读取、保存和清除凭据', async () => {
  let credentials = { username: 'teacher' }
  const view = await mountView('source/001-identity/web/LoginView.vue', {
    response: { token: 'token', user: { id: 2, role: 'student', username: '20260001' } },
    desktopBridge: {
      getSavedCredentials: async () => ({ available: true, credentials }),
      saveCredentials: async (value) => {
        credentials = value
      },
      clearCredentials: async () => {
        credentials = null
      },
    },
  })
  await settle()
  assert.deepEqual(
    findNodes(view.root, 'el-input').map((node) => node.props.modelValue),
    ['teacher', ''],
  )
  assert.equal(findNodes(view.root, 'el-checkbox').length, 1)
  assert.equal(view.requests.length, 0)
  await submitLogin(view)
  assert.deepEqual(credentials, { username: '20260001', password: '123456', remember: true })
  const clear = findNodes(view.root, 'el-button').find((node) =>
    textOf(node).includes('清除已保存的账号和密码'),
  )
  await clear.props.onClick()
  assert.equal(credentials, null)
  assert.equal(findNodes(view.root, 'el-input')[1].props.modelValue, '')
})

test('桌面凭据：取消勾选即清除保存记录', async () => {
  let clears = 0
  const view = await mountView('source/001-identity/web/LoginView.vue', {
    desktopBridge: {
      getSavedCredentials: async () => ({
        available: true,
        credentials: { username: 'teacher' },
      }),
      saveCredentials: async () => assert.fail('取消勾选无需保存凭据'),
      clearCredentials: async () => {
        clears++
      },
    },
  })
  await settle()
  const checkbox = findNodes(view.root, 'el-checkbox')[0]
  assert.equal(checkbox.props.modelValue, true)
  checkbox.props['onUpdate:modelValue'](false)
  await checkbox.props.onChange(false)
  await settle()
  assert.equal(clears, 1)
  assert.equal(view.requests.length, 0)
})

for (const status of [200, 401, 429]) {
  test('HTTP 桌面端仅在点击登录后使用系统密码，响应 ' + status, async () => {
    const calls = []
    const view = await mountView('source/001-identity/web/LoginView.vue', {
      protocol: 'http:',
      desktopBridge: {
        getSavedCredentials: async () => ({
          available: true,
          credentials: { username: 'teacher' },
        }),
        loginWithSavedPassword: async (username) => {
          calls.push(username)
          return {
            status,
            data:
              status === 200
                ? { token: 'demo-token', user: { id: 1, username, role: 'teacher' } }
                : { message: '登录失败', accountRetryAfter: 120 },
          }
        },
        saveCredentials: async () => assert.fail('不得用空密码覆盖系统密码'),
        clearCredentials: async () => calls.push('clear'),
      },
    })
    await settle()
    assert.equal(findNodes(view.root, 'el-input')[1].props.placeholder, '••••••••')
    assert.deepEqual(calls, [])
    await findNodes(view.root, 'el-form')[0].props.onSubmit({ preventDefault() {} })
    await settle()
    assert.deepEqual(calls, status === 401 ? ['teacher', 'clear'] : ['teacher'])
    assert.equal(view.requests.length, 0)
    assert.equal(view.navigations.length, status === 200 ? 1 : 0)
    view.dispose()
  })
}

test('首次勾选后只向桌面凭据服务保存账号密码', async () => {
  const writes = []
  const view = await mountView('source/001-identity/web/LoginView.vue', {
    protocol: 'http:',
    desktopBridge: {
      getSavedCredentials: async () => ({ available: true, credentials: null }),
      saveCredentials: async (value) => writes.push(value),
      clearCredentials: async () => {},
    },
    response: { token: 'token', user: { id: 2, role: 'student', username: '20260001' } },
  })
  const check = findNodes(view.root, 'el-checkbox')[0]
  assert.equal(check.props.modelValue, false)
  check.props['onUpdate:modelValue'](true)
  await submitLogin(view)
  assert.deepEqual(writes, [{ username: '20260001', password: '123456', remember: true }])
  assert.ok(!localStorage.values().some((value) => value.includes('123456')))
  view.dispose()
})

test('桌面凭据读取失败时仍显示选项，重试后可以恢复', async () => {
  let attempts = 0
  const view = await mountView('source/001-identity/web/LoginView.vue', {
    desktopBridge: {
      getSavedCredentials: async () => {
        if (++attempts === 1) throw new Error('Windows credential store unavailable')
        return { available: true, credentials: { username: 'teacher' } }
      },
      saveCredentials: async () => {},
      clearCredentials: async () => {},
    },
  })
  await settle()
  assert.equal(findNodes(view.root, 'el-checkbox')[0].props.disabled, true)
  assert.match(textOf(view.root), /仍可手动登录/)
  const retry = findNodes(view.root, 'el-button').find((node) => textOf(node).trim() === '重试')
  await retry.props.onClick()
  await settle()
  assert.equal(attempts, 2)
  assert.equal(findNodes(view.root, 'el-checkbox')[0].props.disabled, false)
  assert.equal(findNodes(view.root, 'el-input')[0].props.modelValue, 'teacher')
  view.dispose()
})

test('桌面凭据服务不可用时仍可手动登录', async () => {
  const view = await mountView('source/001-identity/web/LoginView.vue', {
    desktopBridge: {
      getSavedCredentials: async () => ({ available: false, credentials: null }),
      saveCredentials: async () => assert.fail('不可用时不应保存凭据'),
      clearCredentials: async () => assert.fail('不可用时不应清除凭据'),
    },
    response: { token: 'token', user: { id: 2, role: 'student', username: '20260001' } },
  })
  await settle()
  assert.equal(findNodes(view.root, 'el-checkbox')[0].props.disabled, true)
  await submitLogin(view)
  assert.equal(view.navigations.length, 1)
  view.dispose()
})

test('普通浏览器不显示 Windows 专用的记住密码选项', async () => {
  const view = await mountView('source/001-identity/web/LoginView.vue')
  await settle()
  assert.equal(findNodes(view.root, 'el-checkbox').length, 0)
  view.dispose()
})

test('旧 Windows 权限不足时不清除已保存账号，也不转发登录请求', async () => {
  let clears = 0
  const view = await mountView('source/001-identity/web/LoginView.vue', {
    desktopBridge: {
      getSavedCredentials: async () => ({
        available: true,
        status: 'saved',
        credentials: { username: 'teacher' },
      }),
      loginWithSavedPassword: async () => {
        throw 'Command login_with_saved_password not allowed by ACL'
      },
      saveCredentials: async () => {},
      clearCredentials: async () => {
        clears++
      },
    },
  })
  await settle()
  await findNodes(view.root, 'el-form')[0].props.onSubmit({ preventDefault() {} })
  await settle()
  assert.equal(clears, 0)
  assert.equal(view.requests.length, 0)
  assert.equal(view.navigations.length, 0)
  assert.equal(findNodes(view.root, 'el-input')[0].props.modelValue, 'teacher')
  view.dispose()
})

for (const [status, available, hint] of [
  ['empty', true, ''],
  ['page_unavailable', false, '当前页面无法使用'],
  ['invalid_record', true, '请手动登录后重新保存'],
]) {
  test('Windows 凭据状态 ' + status, async () => {
    const view = await mountView('source/001-identity/web/LoginView.vue', {
      desktopBridge: {
        getSavedCredentials: async () => ({ status, available, credentials: null }),
        saveCredentials: async () => {},
        clearCredentials: async () => {},
      },
    })
    await settle()
    assert.equal(findNodes(view.root, 'el-checkbox')[0].props.disabled, !available)
    const visible = textOf(view.root)
    if (hint) assert.ok(visible.includes(hint))
    else assert.ok(!visible.includes('无法读取'))
    assert.ok(!findNodes(view.root, 'el-button').some((node) => textOf(node).trim() === '重试'))
    view.dispose()
  })
}
