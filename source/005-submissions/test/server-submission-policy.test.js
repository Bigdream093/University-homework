import {
  assert,
  countReads,
  db,
  extendedDeadline,
  fixture,
  test,
} from '../../_shared/test/_support/redundancy-regressions.js'

for (const [policy, canSubmit] of [
  ['designated', false],
  ['any', true],
]) {
  test(`submission-policy reads the approved group deadline once: ${policy}`, async (t) => {
    const f = fixture({ group: true, policy })
    db.prepare(
      "INSERT INTO extension_requests(assignment_id,assignment_group_id,requester_id,reason,requested_deadline,approved_deadline,status,created_at) VALUES(?,?,?,'延期',?,?,'approved',datetime('now'))",
    ).run(f.assignmentId, f.groupId, f.students[0].id, extendedDeadline, extendedDeadline)
    const counter = countReads(t, /SELECT \* FROM extension_requests/)
    const { body } = await f.get('submission-policy', f.students[1]).expect(200)
    assert.equal(counter.reads.length, 1)
    assert.equal(body.effective_deadline, extendedDeadline)
    assert.equal(body.can_submit, canSubmit)
    assert.equal(body.is_late, false)
    assert.deepEqual(Object.keys(body).sort(), [
      'can_submit',
      'effective_deadline',
      'is_late',
      'server_now',
    ])
  })
}

test('submission-policy does not query extensions when the original deadline is absent', async (t) => {
  const f = fixture()
  db.prepare('UPDATE assignments SET deadline=NULL WHERE id=?').run(f.assignmentId)
  const counter = countReads(t, /SELECT \* FROM extension_requests/)
  const { body } = await f.get('submission-policy').expect(200)
  assert.equal(counter.reads.length, 0)
  assert.equal(body.effective_deadline, null)
  assert.equal(body.is_late, false)
  assert.equal(body.can_submit, true)
})

test('submission-policy and student-page avoid unavailable-subject reads', async (t) => {
  const f = fixture({ group: true, assigned: false })
  const counter = countReads(t, /SELECT \* FROM (?:extension_requests|group_submissions)/)
  const { body: page } = await f.get('student-page', f.students[1]).expect(200)
  const { body: policy } = await f.get('submission-policy', f.students[1]).expect(200)
  assert.equal(counter.reads.length, 0)
  assert.equal(page.submission, null)
  assert.equal(page.context.can_submit, false)
  assert.equal(policy.can_submit, false)
  assert.equal(policy.effective_deadline, null)
  assert.equal(policy.is_late, false)
})
