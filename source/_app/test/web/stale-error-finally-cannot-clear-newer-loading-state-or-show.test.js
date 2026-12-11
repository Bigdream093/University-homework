import { assert, fixture, test } from './_support/async-list.js'

test('stale error/finally cannot clear a newer loading state or show an error', async (t) => {
  const { list, requests } = fixture(t)
  const first = list.load(),
    second = list.load()
  requests[0].reject(new Error('stale failure'))
  await first
  assert.equal(list.loading.value, true)
  assert.equal(list.loadError.value, '')
  requests[1].reject(new Error('current failure'))
  await second
  assert.match(list.loadError.value, /current failure/)
  const retry = list.load()
  assert.equal(list.loadError.value, '')
  requests[2].resolve([])
  await retry
  assert.equal(list.loaded.value, true)
})
