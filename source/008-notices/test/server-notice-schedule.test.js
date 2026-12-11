import { migrate } from '../../_app/server/src/database/migrations.js'
import { assert, call, db, fixture, test } from '../../_shared/test/_support/unified-workflows.js'

test('升级将到期和未来排期都转为草稿，保留原内容与已发布记录', async () => {
  const { c } = await fixture()
  const list = `/courses/${c.id}/notices`
  const due = await call('teacher', 'post', list, { title: '已到期', content: '旧正文' }, 201)
  const future = await call('teacher', 'post', list, { title: '未到期', content: '旧正文' }, 201)
  const published = await call(
    'teacher',
    'post',
    list,
    { title: '已发布', status: 'published' },
    201,
  )
  const schedule = db.prepare("UPDATE notices SET status='scheduled',scheduled_at=? WHERE id=?")
  schedule.run('2020-01-01 00:00:00', due.id)
  schedule.run('2099-01-01 00:00:00', future.id)
  db.prepare('UPDATE notices SET scheduled_at=? WHERE id=?').run(
    '2020-01-01 00:00:00',
    published.id,
  )
  db.prepare('DELETE FROM schema_migrations WHERE version=?').run(
    '2026-12-remove-notice-scheduling',
  )
  migrate(db)
  migrate(db)

  for (const old of [due, future]) {
    const draft = await call('teacher', 'get', '/notices/' + old.id)
    assert.equal(draft.status, 'draft')
    assert.equal(draft.scheduled_at, null)
    assert.equal(draft.title, old.title)
    assert.equal(draft.content, old.content)
    assert.equal(draft.revisions.length, 1)
    await call('alice', 'get', '/notices/' + old.id, undefined, 404)
  }
  const retained = await call('teacher', 'get', '/notices/' + published.id)
  assert.equal(retained.status, 'published')
  assert.equal(retained.published_at, published.published_at)
  assert.equal(retained.scheduled_at, null)
  assert.deepEqual(
    (await call('alice', 'get', list)).map((row) => row.id),
    [published.id],
  )

  const payload = { title: '排期', status: 'scheduled', scheduled_at: '2099-01-01 00:00:00' }
  await call('teacher', 'post', list, payload, 400)
  await call('teacher', 'put', '/notices/' + future.id, payload, 400)
  const sent = await call('teacher', 'put', '/notices/' + future.id, { status: 'published' })
  assert.equal(sent.status, 'published')
  assert.equal(sent.scheduled_at, null)
})
