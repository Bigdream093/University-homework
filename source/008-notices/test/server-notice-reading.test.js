import { assert, call, db, fixture, test } from '../../_shared/test/_support/unified-workflows.js'

test('[core-03] 通知版本阅读、撤回后学生不可见，以及重新发布的独立阅读记录', async () => {
  const { c } = await fixture(),
    n = await call(
      'teacher',
      'post',
      '/courses/' + c.id + '/notices',
      { title: '正式通知', content: '正文'.repeat(200), status: 'published' },
      201,
    )
  const preview = (await call('alice', 'get', '/courses/' + c.id + '/notices'))[0]
  assert.equal(preview.content, undefined)
  assert.ok(preview.content_preview.length <= 160)
  await call('alice', 'get', '/notices/' + n.id)
  assert.equal(db.prepare('SELECT count(*) n FROM notice_reads WHERE notice_id=?').get(n.id).n, 0)
  await call('alice', 'post', '/notices/' + n.id + '/read', { revision: 1 })
  await call('alice', 'post', '/notices/' + n.id + '/read', { revision: 1 })
  assert.equal((await call('teacher', 'get', '/notices/' + n.id + '/readers')).length, 1)
  const changed = await call('teacher', 'put', '/notices/' + n.id, {
    content: '新版内容',
  })
  assert.equal(changed.content_revision, 2)
  assert.equal(
    (await call('alice', 'get', '/my/courses')).find((x) => x.id === c.id).unread_notice_count,
    1,
  )
  await call('alice', 'post', '/notices/' + n.id + '/read', { revision: 1 })
  assert.equal((await call('alice', 'get', '/courses/' + c.id + '/notices'))[0].is_updated, true)
  await call('alice', 'post', '/notices/' + n.id + '/read', { revision: 2 })
  assert.equal((await call('alice', 'get', '/courses/' + c.id + '/notices'))[0].is_updated, false)
  assert.equal(
    (await call('alice', 'get', '/my/courses')).find((x) => x.id === c.id).unread_notice_count,
    0,
  )
  await call('teacher', 'put', '/notices/' + n.id, { status: 'draft' }, 400)
  await call(
    'teacher',
    'put',
    '/notices/' + n.id,
    { status: 'scheduled', scheduled_at: '2099-01-01 00:00:00' },
    400,
  )
  await call('teacher', 'delete', '/notices/' + n.id, undefined, 400)
  await call('teacher', 'post', '/notices/' + n.id + '/withdraw', {
    reason: '误发私人说明',
  })
  assert.deepEqual(await call('alice', 'get', '/courses/' + c.id + '/notices'), [])
  await call('alice', 'get', '/notices/' + n.id, undefined, 404)
  assert.equal(
    (await call('alice', 'get', '/my/courses')).find((x) => x.id === c.id).unread_notice_count,
    0,
  )
  const history = await call('teacher', 'get', '/notices/' + n.id)
  assert.equal(history.published_at, n.published_at)
  assert.equal(history.revisions.length, 2)
  assert.equal(history.withdrawn_reason, '误发私人说明')
  assert.equal((await call('teacher', 'get', '/notices/' + n.id + '/readers')).length, 1)
  await call('teacher', 'put', '/notices/' + n.id, { status: 'published' }, 409)
  await call('alice', 'post', '/notices/' + n.id + '/read', {}, 409)

  const republished = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/notices',
    { title: history.title, content: history.content, status: 'published' },
    201,
  )
  assert.notEqual(republished.id, n.id)
  assert.equal(republished.content_revision, 1)
  const list = await call('alice', 'get', '/courses/' + c.id + '/notices')
  assert.deepEqual(
    list.map(({ id, is_read }) => ({ id, is_read })),
    [{ id: republished.id, is_read: false }],
  )
  assert.deepEqual(await call('teacher', 'get', '/notices/' + republished.id + '/readers'), [])
  assert.equal((await call('teacher', 'get', '/notices/' + n.id + '/readers')).length, 1)
})
