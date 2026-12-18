import {
  assert,
  button,
  click,
  input,
  nodes,
  ref,
  settle,
  student,
  test,
} from './_support/business-interactions.js'

test('提交页：服务器判为迟交后，异步时钟校准不会清掉迟交提示', async () => {
  const currentTime = ref(Date.parse('2026-10-16T12:01:00+08:00'))
  const view = await student({
    a: { server_now: '2026-10-16 12:01:00' },
    context: { effective_deadline: '2026-10-16 12:00:00' },
    policy: { server_now: '2026-10-16 12:01:00', is_late: true },
    run: async () => {
      throw new Error('模拟上传失败')
    },
    dependencies: {
      'useServerClock.js': {
        useServerClock: () => ({
          currentTime,
          syncServerTime(serverTime) {
            currentTime.value = Date.parse(serverTime.replace(' ', 'T') + '+08:00')
          },
        }),
      },
    },
  })

  await input(nodes(view.root, 'el-input')[0], '迟交答案')
  await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
  await click(button(view, '仍要迟交'))
  assert.ok(nodes(view.root, 'el-alert').some((node) => node.props.title === '作业已超过截止时间'))

  currentTime.value = Date.parse('2026-10-16T11:59:30+08:00')
  await settle()
  assert.ok(nodes(view.root, 'el-alert').some((node) => node.props.title === '作业已超过截止时间'))
})
