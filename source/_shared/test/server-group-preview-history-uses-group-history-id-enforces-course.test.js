import {
  PNG_1PX,
  app,
  assert,
  call,
  db,
  fixture,
  lockGroups,
  request,
  submitWithPreviews,
  test,
} from './_support/unified-workflows.js'

test('group preview history uses the group history id and enforces course membership', async () => {
  const { c, alice, bob, cara } = await fixture()
  const group = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/groups',
    { name: '看图组', member_ids: [alice, bob], leader_id: alice },
    201,
  )
  const assignmentRow = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '小组图片',
      type: 'document',
      status: 'draft',
      work_mode: 'group',
      allow_resubmit_count: -1,
      deadline: '2099-01-01 00:00:00',
      require_preview_image: true,
    },
    201,
  )
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/groups',
    { member_ids: [cara], leader_id: cara },
    201,
  )
  await lockGroups('teacher', c.id)
  await call('teacher', 'post', '/assignments/' + assignmentRow.id + '/groups/snapshot', {})
  await call('teacher', 'post', '/assignments/' + assignmentRow.id + '/publish')
  const submitted = await submitWithPreviews('alice', assignmentRow, 'group-preview-history', [
    PNG_1PX,
  ])
  assert.equal(submitted.status, 201, submitted.text)
  const historyId = db
    .prepare('SELECT id FROM group_submission_history WHERE group_submission_id=?')
    .get(submitted.body.id).id
  const visible = await call('bob', 'get', '/group-submission-history/' + historyId + '/previews')
  assert.equal(visible.length, 1)
  await call('cara', 'get', '/group-submission-history/' + historyId + '/previews', undefined, 403)
  const image = visible[0]
  const tickets = await call('bob', 'post', '/previews/view-ticket', {
    ids: [image.id],
  })
  const ticketUrl = tickets.tickets[image.id].file
  assert.equal((await request(app).get(ticketUrl)).status, 200)
  await call('cara', 'get', '/group-submission-previews/' + image.id + '/file', undefined, 403)
  await call('cara', 'post', '/previews/view-ticket', { ids: [image.id] }, 403)
  db.prepare("UPDATE assignments SET status='draft' WHERE id=?").run(assignmentRow.id)
  assert.equal((await request(app).get(ticketUrl)).status, 404)
  db.prepare("UPDATE assignments SET status='published' WHERE id=?").run(assignmentRow.id)
  db.prepare('DELETE FROM course_students WHERE course_id=? AND student_id=?').run(c.id, bob)
  assert.equal((await request(app).get(ticketUrl)).status, 403)
})
