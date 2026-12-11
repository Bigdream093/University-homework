import {
  Vue,
  assert,
  findNodes,
  mountView,
  submitLogin,
  test,
  textOf,
} from '../../_app/test/web/helpers/frontend-regressions.js'

for (const delay of [119, 120, 900]) {
  test('登录限流：等待 ' + delay + ' 秒时的按钮和提交限制', async (t) => {
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    const longWait = delay >= 120
    const addressLimit = delay === 900
    const view = await mountView('source/001-identity/web/LoginView.vue', {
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
    assert.match(
      textOf(button()),
      addressLimit ? /15:00 后可重试/ : longWait ? /02:00 后可重试/ : /进入课程助手/,
    )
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
    assert.match(textOf(button()), /进入课程助手/)
    await submitLogin(view)
    assert.equal(view.requests.length, 2)
  })
}
