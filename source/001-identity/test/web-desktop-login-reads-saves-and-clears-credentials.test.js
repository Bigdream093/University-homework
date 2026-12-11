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
  let credentials = { username: 'teacher', password: 'old-password' }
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
    ['teacher', 'old-password'],
  )
  assert.equal(findNodes(view.root, 'el-checkbox').length, 1)
  assert.equal(view.requests.length, 0)
  await submitLogin(view)
  assert.deepEqual(credentials, { username: '20260001', password: '123456', remember: true })
  const clear = findNodes(view.root, 'el-button').find((node) =>
    textOf(node).includes('清除已保存密码'),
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
        credentials: { username: 'teacher', password: 'saved-password' },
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
