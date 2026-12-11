import { assert, fixture, test } from './_support/async-list.js'

test('deactivation and disposal invalidate pending work and callbacks', async (t) => {
  const { list, requests, commits, scope } = fixture(t)
  const pending = list.load()
  list.cancel()
  assert.equal(requests[0].signal.aborted, true)
  requests[0].resolve(['inactive'])
  await pending
  const next = list.load()
  scope.stop()
  requests[1].resolve(['unmounted'])
  await next
  await list.load()
  assert.deepEqual(list.data.value, [])
  assert.deepEqual(commits, [])
  assert.equal(requests.length, 2)
  assert.equal(list.loading.value, false)
})
