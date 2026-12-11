import { assert, fixture, test } from './_support/async-list.js'

test('newer list wins even when the old transport ignores abort', async (t) => {
  const { list, requests, commits } = fixture(t)
  const first = list.load(),
    second = list.reload()
  assert.equal(requests[0].signal.aborted, true)
  requests[1].resolve(['new'])
  await second
  requests[0].resolve(['old'])
  await first
  assert.deepEqual(list.data.value, ['new'])
  assert.deepEqual(commits, [['new']])
  assert.equal(list.loading.value, false)
})
