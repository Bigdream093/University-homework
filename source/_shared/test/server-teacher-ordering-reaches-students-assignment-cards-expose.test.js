import { assert, assignment, call, fixture, submit, test } from './_support/unified-workflows.js'

test('teacher ordering reaches students and assignment cards expose progress counts', async () => {
  const { c } = await fixture()
  const first = await assignment(c, { title: '先创建' }),
    second = await assignment(c, { title: '后创建' })
  let teacher = await call('teacher', 'get', '/courses/' + c.id + '/assignments')
  assert.deepEqual(
    teacher.slice(0, 2).map((a) => a.id),
    [second.id, first.id],
  )
  await call('teacher', 'post', '/assignments/' + second.id + '/move', {
    direction: 'down',
  })
  teacher = await call('teacher', 'get', '/courses/' + c.id + '/assignments')
  assert.deepEqual(
    teacher.slice(0, 2).map((a) => a.id),
    [first.id, second.id],
  )
  assert.deepEqual(
    (await call('alice', 'get', '/courses/' + c.id + '/assignments')).slice(0, 2).map((a) => a.id),
    [first.id, second.id],
  )
  await submit('alice', first, 'ordered-progress')
  const progress = (await call('teacher', 'get', '/courses/' + c.id + '/assignments')).find(
    (a) => a.id === first.id,
  )
  assert.equal(progress.expected_count, 3)
  assert.equal(progress.unsubmitted_count, 2)
  assert.equal(progress.pending_review_count, 1)
  const n1 = await call(
      'teacher',
      'post',
      '/courses/' + c.id + '/notices',
      { title: '通知一', status: 'published' },
      201,
    ),
    n2 = await call(
      'teacher',
      'post',
      '/courses/' + c.id + '/notices',
      { title: '通知二', status: 'published' },
      201,
    )
  await call('teacher', 'post', '/notices/' + n2.id + '/move', {
    direction: 'down',
  })
  assert.deepEqual(
    (await call('alice', 'get', '/courses/' + c.id + '/notices')).slice(0, 2).map((n) => n.id),
    [n1.id, n2.id],
  )
})
