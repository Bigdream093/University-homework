import { assert, call, db, fixture, test } from './_support/unified-workflows.js'

test('retired course question endpoints return 404 and fresh databases omit retired tables', async () => {
  const { c } = await fixture()
  await call('alice', 'get', `/courses/${c.id}/questions`, undefined, 404)
  await call('alice', 'post', `/courses/${c.id}/questions`, { title: '历史入口' }, 404)
  await call('teacher', 'get', `/courses/${c.id}/questions/public`, undefined, 404)
  await call('teacher', 'get', '/questions/1', undefined, 404)
  assert.deepEqual(
    db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('course_questions','question_replies','question_publications','question_visibility_events')",
      )
      .all(),
    [],
  )
})
