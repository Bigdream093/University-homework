import assert from 'node:assert/strict'
import test from 'node:test'
import { parseChinaTime } from '../../_shared/web/shared/base/time/parseChinaTime.js'
import {
  formatRemainingTime,
  getDeadlineState,
  pickReminderAssignment,
} from '../../_shared/web/shared/base/time/deadline.js'

test('截止时间拒绝无效日期并接受纪元零点', () => {
  for (const value of [
    null,
    '',
    '2026-02-29 12:00:00',
    '2024-04-31 00:00:00',
    '2026-10-01 24:00',
  ]) {
    assert.equal(parseChinaTime(value), null)
    assert.equal(getDeadlineState(value, 0).kind, 'none')
  }
  assert.equal(parseChinaTime('2024-02-29T12:15'), Date.parse('2024-02-29T12:15:00+08:00'))
  assert.equal(parseChinaTime('1970-01-01 08:00:00'), 0)
  assert.equal(getDeadlineState('1970-01-01 08:00:00', 1000).kind, 'late')
})

test('截止提醒保留天、小时和分钟，截止秒内仍准时', () => {
  const deadline = '2026-10-26 17:00:00'
  for (const [current, expected] of [
    ['2026-10-17T12:00:00+08:00', '剩余 9 天 5 小时'],
    ['2026-10-17T18:00:00+08:00', '剩余 8 天 23 小时'],
    ['2026-10-16T16:00:00+08:00', '剩余 10 天 1 小时'],
    ['2026-10-16T17:00:00+08:00', '剩余 10 天'],
    ['2026-10-17T12:30:00+08:00', '剩余 9 天 4 小时'],
    ['2026-10-17T04:00:00Z', '剩余 9 天 5 小时'],
    ['2026-10-25T17:00:00+08:00', '剩余 24小时'],
    ['2026-10-26T16:30:00+08:00', '剩余 30分钟'],
    ['2026-10-26T17:00:01+08:00', '已截止'],
  ]) {
    assert.equal(
      formatRemainingTime(getDeadlineState(deadline, Date.parse(current))),
      expected,
      current,
    )
  }

  const time = Date.parse('2026-10-26T17:00:00+08:00')
  assert.notEqual(getDeadlineState(deadline, time).kind, 'late')
  assert.notEqual(getDeadlineState(deadline, time + 999).kind, 'late')
  assert.equal(getDeadlineState(deadline, time + 1000).kind, 'late')
  assert.equal(formatRemainingTime(getDeadlineState(null, time)), '')
  assert.equal(formatRemainingTime(undefined), '')
})

test('截止提醒使用学生有效截止，优先提醒可补交的逾期作业和退回作业', () => {
  const now = Date.parse('2026-10-16T17:00:00+08:00')
  const assignment = (id, effective_deadline, extra = {}) => ({
    id,
    effective_deadline,
    status: 'published',
    can_submit: true,
    ...extra,
  })
  const graded = assignment(1, '2026-10-26 17:00:00', { submission_status: 'graded' })
  const extended = assignment(2, '2026-10-18 17:00:00', { deadline: '2026-10-17 17:00:00' })
  const past = assignment(3, '2026-10-15 17:00:00')
  const excluded = [
    assignment(4, '2026-10-17 17:00:00', { status: 'closed' }),
    assignment(5, '2026-10-17 17:00:00', { status: 'draft' }),
    assignment(6, '2026-10-17 17:00:00', { not_assigned: true }),
    assignment(7, null),
    assignment(8, 'invalid'),
    assignment(11, '2026-10-17 17:00:00', { can_submit: false }),
    assignment(12, '2026-10-17 17:00:00', { submission_status: 'submitted' }),
  ]
  const selected = pickReminderAssignment([graded, extended, past, ...excluded], now)
  assert.equal(selected.id, past.id)
  const returned = assignment(13, null, { submission_status: 'returned' })
  assert.equal(pickReminderAssignment([graded, past], now).id, past.id)
  assert.equal(pickReminderAssignment([extended, returned], now).id, returned.id)
  assert.equal(
    pickReminderAssignment([graded, extended], now).effective_deadline,
    extended.effective_deadline,
  )
  assert.equal(pickReminderAssignment(excluded, now), null)
  assert.equal(pickReminderAssignment([], now), null)
  const boundary = assignment(10, '2026-10-16 17:00:00')
  assert.equal(pickReminderAssignment([boundary, extended], now + 999).id, boundary.id)
})
