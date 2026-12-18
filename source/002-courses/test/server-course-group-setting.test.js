import {
  assert,
  call,
  db,
  test,
  fixture,
  assignment,
} from '../../_shared/test/_support/unified-workflows.js'
import { migrate } from '../../_app/server/src/database/migrations.js'

for (const course_type of ['regular', 'temporary']) {
  test(course_type + ' 课程默认关闭分组，组队、分组作业和重新发布受开关约束', async () => {
    const name = course_type + '课程'
    const course = await call('teacher', 'post', '/courses', { name, course_type }, 201)
    assert.equal(course.group_enabled, false)
    const url = '/courses/' + course.id
    const set = (group_enabled, status = 200) =>
      call('teacher', 'put', url, { name, group_enabled }, status)
    await set('false', 400)
    await call('teacher', 'post', url + '/groups', {}, 409)
    await call('teacher', 'post', url + '/group-formation', { action: 'open' }, 409)
    await call('teacher', 'post', url + '/assignments', { work_mode: 'group' }, 409)
    const personal = await assignment(course, { status: 'draft' })
    await call('teacher', 'put', '/assignments/' + personal.id, { work_mode: 'group' }, 409)
    assert.equal((await set(true)).group_enabled, true)
    assert.equal((await call('teacher', 'put', url, { name })).group_enabled, true)
    await call('teacher', 'post', url + '/group-formation', { action: 'open' })
    await set(false, 409)
    await call('teacher', 'post', url + '/group-formation', { action: 'review' })
    await call('teacher', 'put', '/assignments/' + personal.id, { work_mode: 'group' }, 409)
    // Simulate an existing group draft while the course has been unlocked.
    const draft = personal
    db.prepare("UPDATE assignments SET work_mode='group' WHERE id=?").run(draft.id)
    await set(false, 409)
    db.prepare("UPDATE assignments SET status='published' WHERE id=?").run(draft.id)
    await set(false, 409)
    await call('teacher', 'post', '/assignments/' + draft.id + '/close')
    assert.equal((await set(false)).group_enabled, false)
    await call('teacher', 'post', '/assignments/' + draft.id + '/publish', {}, 409)
    assert.equal(
      db.prepare('SELECT status FROM assignments WHERE id=?').get(draft.id).status,
      'closed',
    )
  })
}

test('关闭后保留课程小组，重新开启可恢复，迁移只回填一次', async () => {
  const { c, alice } = await fixture()
  const url = '/courses/' + c.id
  await call(
    'teacher',
    'post',
    url + '/groups',
    { name: '一组', leader_id: alice, member_ids: [alice] },
    201,
  )
  await call('teacher', 'put', url, { name: c.name, group_enabled: false })
  await call('alice', 'get', url + '/group-formation', undefined, 409)
  await call('alice', 'post', url + '/group-formation', { action: 'leave' }, 409)
  assert.equal((await call('alice', 'get', url)).group_enabled, false)
  migrate(db)
  assert.equal((await call('teacher', 'get', url)).group_enabled, false)
  await call('teacher', 'put', url, { name: c.name, group_enabled: true })
  assert.equal((await call('alice', 'get', url + '/groups')).length, 1)
  const plain = await call('teacher', 'post', '/courses', { name: '普通课' }, 201)
  db.prepare("DELETE FROM schema_migrations WHERE version='2026-12-course-group-enabled'").run()
  db.exec('ALTER TABLE courses DROP COLUMN group_enabled')
  migrate(db)
  assert.equal((await call('teacher', 'get', url)).group_enabled, true)
  assert.equal((await call('teacher', 'get', '/courses/' + plain.id)).group_enabled, false)
})
