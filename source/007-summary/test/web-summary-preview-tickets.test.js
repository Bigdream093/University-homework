import { assert, mock, ref, settle, test } from '../../_shared/test/_support/image-preview.js'
import { useSummaryPreviews } from '../web/behaviors/useSummaryPreviews.js'

test('汇总票据：全量应用跳过未完成批次，缓存命中不重签，旧代响应不覆盖', async () => {
  let finish
  const calls = mock(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const students = ref([{ cells: { 1: { kind: 'group', previews: [{ id: 1 }, { id: 2 }] } } }])
  const previews = useSummaryPreviews(students, ref([{ id: 1 }]))
  const [first, second] = students.value[0].cells[1].previews
  const pending = previews.redeemTickets([1, 1])
  await settle()
  previews.applyTickets()
  assert.equal(first.ticketPending, true)
  assert.equal(second.ticketUnavailable, true)
  finish({ tickets: { 1: { thumbnail: '/thumbnail', preview: '/file' } } })
  await pending
  assert.equal(first.ticketPending, false)
  assert.equal(first.thumbnail, '/thumbnail')
  assert.equal(first.group, true)
  await previews.redeemTickets([1])
  assert.equal(calls.length, 1)
  assert.equal(first.ticketUnavailable, false)
  const stale = previews.redeemTickets([1], true)
  await settle()
  previews.clearTickets()
  first.thumbnail = '/current'
  finish({ tickets: { 1: { thumbnail: '/stale' } } })
  await stale
  assert.equal(first.thumbnail, '/current')
})
