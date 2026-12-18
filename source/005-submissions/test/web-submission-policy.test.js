import {
  assert,
  button,
  click,
  input,
  nodes,
  student,
  test,
  textOf,
} from '../../_shared/test/_support/business-interactions.js'
import { checkPage, checkPolicy } from '../web/responseChecks.js'

for (const [name, a, context, saved] of [
  ['课程归档', { course_status: 'archived' }, { can_submit: false }, null],
  ['作业关闭', { status: 'closed' }, { can_submit: false }, null],
  ['非小组提交人', {}, { can_submit: false, group: { name: '甲组' }, members: [] }, null],
  [
    '自行重交次数用尽',
    { allow_resubmit_count: 0 },
    {},
    { submit_count: 1, resubmit_count: 0, status: 'submitted' },
  ],
  ['已经评分', {}, {}, { submit_count: 1, resubmit_count: 0, status: 'graded' }],
])
  test('提交页权限：' + name + '禁用输入和提交', async () => {
    const view = await student({ a, context, saved })
    if (saved) {
      if (saved.status === 'graded') {
        assert.equal(
          nodes(view.root, 'el-button').some((node) => textOf(node).includes('等待老师退回重做')),
          false,
        )
        assert.match(textOf(view.root), /作业已完成批改，提交已完成/)
      } else {
        assert.equal(button(view, '修改提交').props.disabled, true)
      }
      assert.equal(nodes(view.root, 'el-input').length, 0)
    } else {
      assert.ok(!nodes(view.root, 'el-button').some((node) => textOf(node) === '确认提交'))
      assert.equal(nodes(view.root, 'el-input').length, 0)
      assert.equal(nodes(view.root, 'FileDropZone').length, 0)
    }
    assert.equal(view.calls.length, 0)
  })

test('提交页：同一超时小组作业仅向有提交权限的学生显示迟交提交说明', async () => {
  for (const canSubmit of [true, false]) {
    const view = await student({
      a: { work_mode: 'group', server_now: '2026-10-16 12:01:00' },
      context: {
        can_submit: canSubmit,
        effective_deadline: '2020-01-01 12:00:00',
        group: { name: '甲组' },
        members: [],
      },
    })
    const alert = nodes(view.root, 'el-alert').find(
      (node) => node.props.title === '作业已超过截止时间',
    )
    assert.ok(alert)
    assert.equal(alert.props.description, canSubmit ? '本次提交将记为迟交，老师可以看到。' : '')
  }
})

test('个人作业按提交记录显示结果，只有再次编辑时才提示迟交', async () => {
  for (const status of ['submitted', 'graded']) {
    const view = await student({
      a: { work_mode: 'individual', server_now: '2026-10-16 12:01:00' },
      context: { effective_deadline: '2020-01-01 12:00:00' },
      saved: { status, submit_count: 1, is_late: 0 },
    })
    try {
      const alerts = () =>
        nodes(view.root, 'el-alert')
          .map((n) => n.props.title)
          .join(' ')
      assert.doesNotMatch(alerts(), /指定成员|超过截止/)
      assert.match(textOf(view.root), /准时/)
      if (status === 'submitted') {
        await click(button(view, '修改提交'))
        assert.match(alerts(), /超过截止/)
      }
    } finally {
      view.dispose()
    }
  }
})
test('个人作业重交次数用尽时解释原因', async () => {
  const view = await student({
    a: { allow_resubmit_count: 0 },
    saved: { status: 'submitted', submit_count: 1, is_late: 1 },
  })
  try {
    assert.match(textOf(view.root), /已达到允许的自行重交次数/)
    assert.match(textOf(view.root), /（迟交）/)
    assert.ok(
      nodes(view.root, 'el-alert').every((n) => !String(n.props.title).includes('指定成员')),
    )
  } finally {
    view.dispose()
  }
})

test('自行重交额度为零仍可首次提交，首次之后按额度锁定', async () => {
  const view = await student({ a: { allow_resubmit_count: 0 } })
  const field = nodes(view.root, 'el-input')[0]
  assert.equal(field.props.disabled, false)
  await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
  await input(field, '零次重交额度的首次答案')
  await click(button(view, '确认提交'))
  assert.equal(view.calls.length, 1)
  assert.equal(JSON.parse(view.calls[0].metadata.content).answers.legacy, '零次重交额度的首次答案')
})

test('student page and policy reject ambiguous permissions instead of enabling submission', () => {
  const page = {
    assignment: { id: 1 },
    context: { can_submit: false },
    submission: null,
  }
  assert.equal(checkPage(page), page)
  page.context.can_submit = 'false'
  assert.throws(() => checkPage(page), /返回格式异常/)
  assert.throws(() => checkPolicy({ can_submit: true, is_late: 0 }), /返回格式异常/)
  assert.equal(checkPolicy({ can_submit: true, is_late: false }).can_submit, true)
})
