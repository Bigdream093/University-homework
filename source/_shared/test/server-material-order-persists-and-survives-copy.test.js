import {
  app,
  assert,
  call,
  db,
  fixture,
  login,
  request,
  test,
} from './_support/unified-workflows.js'
import { migrate } from '../../_app/server/src/database/migrations.js'

test('资料顺序持久保存、学生同步、课程复制保序并限制归档修改', async () => {
  const { c } = await fixture()
  const token = await login('teacher')
  const ids = []
  for (const title of ['第一份', '第二份', '第三份']) {
    const response = await request(app)
      .post(`/api/courses/${c.id}/materials`)
      .set('Authorization', 'Bearer ' + token)
      .field('title', title)
      .attach('file', Buffer.from(title), { filename: 'notes.txt' })
    assert.equal(response.status, 201, response.text)
    ids.push(response.body.id)
  }
  const list = () => call('teacher', 'get', `/courses/${c.id}/materials`)
  assert.deepEqual(
    (await list()).map((row) => row.id),
    [ids[2], ids[1], ids[0]],
  )
  const original = await list()
  await call('teacher', 'post', `/materials/${ids[0]}/move`, {
    direction: 'up',
  })
  const ordered = await list()
  assert.deepEqual(
    ordered.map((row) => row.id),
    [ids[2], ids[0], ids[1]],
  )
  assert.deepEqual(
    (await call('alice', 'get', `/courses/${c.id}/materials`)).map((row) => row.id),
    ordered.map((row) => row.id),
  )
  for (const row of ordered) {
    const prior = original.find((item) => item.id === row.id)
    assert.equal(row.created_at, prior.created_at)
    assert.equal(row.download_count, prior.download_count)
  }
  await call('teacher', 'post', `/materials/${ids[2]}/move`, {
    direction: 'up',
  })
  assert.deepEqual(
    (await list()).map((row) => row.id),
    ordered.map((row) => row.id),
  )
  await call('alice', 'post', `/materials/${ids[0]}/move`, { direction: 'up' }, 403)
  await call('teacher', 'post', `/materials/${ids[0]}/move`, undefined, 400)
  await call('teacher', 'post', `/materials/${ids[0]}/move`, { direction: 'sideways' }, 400)
  await call('alice', 'post', `/materials/${ids[1]}/move`, { direction: 'top' }, 403)
  assert.deepEqual(await list(), ordered)
  const move = (id, direction) => call('teacher', 'post', `/materials/${id}/move`, { direction })
  const order = async () => (await list()).map(({ id }) => id)
  assert.deepEqual(await move(ids[1], 'top'), { moved: true })
  assert.deepEqual(await order(), [ids[1], ids[2], ids[0]])
  const firstOrder = db.prepare('SELECT sort_order FROM materials WHERE id=?').get(ids[1])
  assert.deepEqual(await move(ids[1], 'top'), { moved: false })
  assert.deepEqual(
    db.prepare('SELECT sort_order FROM materials WHERE id=?').get(ids[1]),
    firstOrder,
  )
  assert.deepEqual(await move(ids[1], 'up'), { moved: false })
  assert.deepEqual(await move(ids[0], 'down'), { moved: false })
  assert.deepEqual(await move(ids[1], 'down'), { moved: true })
  assert.deepEqual(await order(), [ids[2], ids[1], ids[0]])
  assert.deepEqual(await call('alice', 'get', `/courses/${c.id}/materials`), await list())
  const copied = await call('teacher', 'post', `/courses/${c.id}/copy`, { name: '顺序复制' }, 201)
  assert.deepEqual(
    (await call('teacher', 'get', `/courses/${copied.id}/materials`)).map(({ title }) => title),
    (await list()).map(({ title }) => title),
  )
  await call('teacher', 'post', `/courses/${c.id}/archive`)
  await call('teacher', 'post', `/materials/${ids[0]}/move`, { direction: 'down' }, 409)
  await call('teacher', 'post', `/materials/${ids[0]}/move`, { direction: 'top' }, 409)
})

test('升级按旧页面的实际顺序迁移各课程资料，重跑保持单一顺序', async () => {
  const { c } = await fixture()
  const { c: other } = await fixture()
  db.exec(`
    ALTER TABLE materials ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1));
    CREATE INDEX idx_materials_pinned_order ON materials(course_id,pinned DESC,sort_order,id);
  `)
  const insert = db.prepare(`
    INSERT INTO materials(course_id,teacher_id,title,file_url,file_name,file_size,created_at,sort_order,pinned)
    VALUES(?,?,'旧资料','materials/test.txt','test.txt',1,'2026-12-01 10:00:00',?,?)
  `)
  const legacy = [
    [c, -10, 0],
    [other, 9, 1],
    [c, 20, 1],
    [c, -10, 0],
    [other, -12, 0],
  ]
  for (const [course, sortOrder, pinned] of legacy) {
    insert.run(course.id, course.teacher_id, sortOrder, pinned)
  }
  const courseIds = [c.id, other.id]
  const oldOrders = courseIds.map((id) =>
    db
      .prepare('SELECT id FROM materials WHERE course_id=? ORDER BY pinned DESC,sort_order,id')
      .all(id)
      .map(({ id }) => id),
  )
  db.prepare('DELETE FROM schema_migrations WHERE version=?').run('2026-12-material-single-order')
  migrate(db)
  migrate(db)
  assert.equal(
    db.prepare("SELECT 1 FROM pragma_table_info('materials') WHERE name='pinned'").get(),
    undefined,
  )
  for (const [index, id] of courseIds.entries()) {
    const rows = await call('teacher', 'get', `/courses/${id}/materials`)
    assert.deepEqual(
      rows.map(({ id }) => id),
      oldOrders[index],
    )
    assert.ok(rows.every((row) => !('pinned' in row)))
  }
})
