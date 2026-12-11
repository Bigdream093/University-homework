import {
  assert,
  assignment,
  call,
  extension,
  fixture,
  row,
  test,
} from './_support/business-boundaries.js'

test('outsider teacher and enrolled student cannot mutate teacher-owned operations', async () => {
  const f = await fixture(),
    a = await assignment(f),
    e = await extension(f, a)
  for (const actor of [f.outsider, f.student]) {
    await call(actor, 'put', `/assignments/${a.id}`, { title: '越权' }, 403)
    await call(actor, 'post', `/assignments/${a.id}/publish`, {}, 403)
    await call(actor, 'post', `/courses/${f.course.id}/archive`, {}, 403)
    await call(actor, 'post', `/extensions/${e.id}/decision`, { status: 'approved' }, 403)
    await call(
      actor,
      'post',
      `/courses/${f.course.id}/groups`,
      {
        name: '越权',
        member_ids: [f.student.id],
        leader_id: f.student.id,
      },
      403,
    )
  }
  assert.equal(row('courses', f.course.id).status, 'active')
  assert.equal(row('assignments', a.id).title, '边界作业')
  assert.equal(row('extension_requests', e.id).status, 'pending')
})
