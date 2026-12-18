import {
  assert,
  button,
  click,
  input,
  nodes,
  student,
  test,
} from './_support/business-interactions.js'

test('提交页：按钮虽按本地时钟显示迟交，但最终以服务器预检判定为准', async () => {
  let confirmations = 0
  const deadline = '2020-01-01 00:00:00'
  const view = await student({
    context: { effective_deadline: deadline },
    policy: {
      server_now: '2019-12-31 23:59:00',
      effective_deadline: deadline,
      is_late: false,
      can_submit: true,
    },
    confirm: async () => {
      confirmations++
    },
  })
  await input(nodes(view.root, 'el-input')[0], '截止前提交')
  await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
  assert.equal(button(view, '仍要迟交').props.disabled, false)
  await click(button(view, '仍要迟交'))
  assert.equal(confirmations, 0)
  assert.equal(view.calls.length, 1)
})
