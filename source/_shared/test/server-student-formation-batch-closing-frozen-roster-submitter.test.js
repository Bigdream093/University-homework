import {
  after,
  assert,
  assignment,
  call,
  db,
  fixture,
  lockGroups,
  test,
  user,
} from './_support/business-boundaries.js'

test('student formation, batch closing, frozen roster and submitter replacement after departure', async () => {
  const f = await fixture()
  const peer = user('student')
  const left = user('student')
  const other = user('student')
  for (const actor of [peer, left, other]) {
    db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
      f.course.id,
      actor.id,
    )
  }
  const endpoint = '/courses/' + f.course.id + '/group-formation'
  await call(f.student, 'post', endpoint, { action: 'create', name: '自主组' }, 403)
  const opened = await call(f.teacher, 'post', endpoint, {
    action: 'open',
    min_size: 2,
    max_size: 2,
  })
  assert.equal(opened.open, true)
  assert.equal('deadline' in opened, false)
  const formed = await call(f.student, 'post', endpoint, { action: 'create' })
  const groupId = formed.own[0].id
  assert.equal(formed.own[0].name, '第 1 组')
  const renamed = await call(f.student, 'post', endpoint, {
    action: 'rename',
    group_id: groupId,
    name: '自主组',
  })
  assert.equal(renamed.own[0].name, '第 1 组 · 自主组')
  const requested = await call(peer, 'post', endpoint, { action: 'request', group_id: groupId })
  await call(
    other,
    'post',
    endpoint,
    { action: 'accept', request_id: requested.requests[0].id },
    403,
  )
  await call(f.student, 'post', endpoint, {
    action: 'accept',
    request_id: requested.requests[0].id,
  })
  await call(other, 'post', endpoint, { action: 'request', group_id: groupId }, 409)
  await call(f.teacher, 'post', endpoint, { action: 'review' })
  await call(other, 'post', endpoint, { action: 'create', name: '已过期' }, 403)
  await call(
    f.teacher,
    'post',
    endpoint,
    { action: 'allocate', member_ids: [left.id, f.student.id], name: '分配组' },
    409,
  )
  const allocated = await call(f.teacher, 'post', endpoint, {
    action: 'allocate',
    member_ids: [left.id, other.id],
    name: '分配组',
  })
  assert.equal(allocated.own.length, 2)
  assert.equal((await call(f.teacher, 'post', endpoint, { action: 'lock' })).state, 'locked')
  const reopened = await call(f.teacher, 'post', endpoint, { action: 'open' })
  assert.equal(reopened.open, true)
  assert.equal(reopened.min_size, 2)
  assert.equal(reopened.max_size, 2)
  assert.equal((await call(f.student, 'get', endpoint)).open, true)

  const a = await assignment(f, { status: 'draft', work_mode: 'group' })
  await call(f.teacher, 'post', '/assignments/' + a.id + '/groups/snapshot', {}, 409)
  await lockGroups(f.teacher, f.course.id, 2, 2)
  await call(
    f.teacher,
    'post',
    '/assignments/' + a.id + '/groups/snapshot',
    { group_ids: [groupId] },
    400,
  )
  await call(f.teacher, 'post', '/assignments/' + a.id + '/groups/snapshot', {})
  assert.equal((await call(f.teacher, 'get', '/assignments/' + a.id + '/groups')).length, 2)
  await call(f.teacher, 'post', '/assignments/' + a.id + '/publish')
  const [before] = await call(f.teacher, 'get', '/assignments/' + a.id + '/groups')
  assert.equal(before.snapshot_leader_id, f.student.id)
  assert.deepEqual(before.published_unassigned, [])
  await call(f.teacher, 'delete', '/courses/' + f.course.id + '/students/' + f.student.id)
  await call(f.student, 'get', '/assignments/' + a.id + '/groups', undefined, 403)
  const [after] = await call(f.teacher, 'get', '/assignments/' + a.id + '/groups')
  assert.equal(after.id, before.id)
  assert.equal(after.members.length, 2)
  assert.equal(after.members.find((member) => member.id === f.student.id).eligible, 0)
  const changeCount = db.prepare(
    'SELECT count(*) AS count FROM assignment_group_submitter_events WHERE group_id=?',
  )
  const beforeChangeCount = changeCount.get(after.id).count
  await call(f.teacher, 'put', '/assignment-groups/' + after.id + '/submitter', {
    submitter_id: peer.id,
  })
  const [updated] = await call(f.teacher, 'get', '/assignments/' + a.id + '/groups')
  assert.equal(updated.submitter_id, peer.id)
  assert.equal('submitter_events' in updated, false)
  assert.equal(changeCount.get(after.id).count, beforeChangeCount)
  assert.deepEqual(updated.members, after.members)
})
