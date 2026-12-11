import {
  assert,
  assignment,
  call,
  extension,
  fixture,
  row,
  test,
  user,
} from '../../_shared/test/_support/business-boundaries.js'

test('extension services enforce ownership, state and deadlines without HTTP middleware', async () => {
  const { requestExtension, reviewExtension, withdrawExtension } =
    await import('../../_shared/server/shared/business/assignmentDeadlines.js')
  const f = await fixture(),
    a = await assignment(f)
  const body = {
    reason: '直接申请',
    requested_deadline: '2099-02-01 00:00:00',
  }
  assert.throws(() => requestExtension(a.id, f.teacher, body), { status: 403 })
  const e = requestExtension(a.id, f.student, body)
  assert.throws(() => requestExtension(a.id, f.student, body), { status: 409 })
  const before = row('extension_requests', e.id)
  for (const actor of [f.student, f.outsider]) {
    assert.throws(() => reviewExtension(e.id, actor, { status: 'approved' }), {
      status: 403,
    })
  }
  for (const deadline of ['invalid', '2000-01-01 00:00:00', a.deadline]) {
    assert.throws(
      () =>
        reviewExtension(e.id, f.teacher, {
          status: 'approved',
          approved_deadline: deadline,
        }),
      { status: 400 },
    )
    assert.deepEqual(row('extension_requests', e.id), before)
  }
  reviewExtension(e.id, f.teacher, { status: 'approved' })
  const approved = row('extension_requests', e.id)
  assert.equal(approved.approved_deadline, body.requested_deadline)
  assert.equal(approved.decided_by, f.teacher.id)
  assert.throws(() => withdrawExtension(e.id, f.student), { status: 409 })
  assert.throws(() => reviewExtension(e.id, f.teacher, { status: 'approved' }), { status: 409 })
  assert.deepEqual(row('extension_requests', e.id), approved)

  const next = requestExtension(a.id, f.student, {
    ...body,
    requested_deadline: '2099-03-01 00:00:00',
  })
  assert.throws(() => withdrawExtension(next.id, user('student')), {
    status: 404,
  })
  assert.throws(() => withdrawExtension(next.id, f.teacher), { status: 403 })
  withdrawExtension(next.id, f.student)
  assert.equal(row('extension_requests', next.id).status, 'withdrawn')
  assert.throws(() => withdrawExtension(next.id, f.student), { status: 409 })
})

test('closed assignment rejects approval but allows rejection; duplicate decisions preserve result', async () => {
  const f = await fixture(),
    a = await assignment(f),
    e = await extension(f, a)
  await call(f.teacher, 'post', `/assignments/${a.id}/close`)
  const before = row('extension_requests', e.id)
  await call(f.teacher, 'post', `/extensions/${e.id}/decision`, { status: 'approved' }, 409)
  assert.deepEqual(row('extension_requests', e.id), before)
  await call(f.teacher, 'post', `/extensions/${e.id}/decision`, {
    status: 'rejected',
    decision_reason: '作业已关闭',
  })
  const rejected = row('extension_requests', e.id)
  assert.equal(rejected.status, 'rejected')
  const studentExtensions = await call(f.student, 'get', `/assignments/${a.id}/extensions`)
  assert.equal(studentExtensions.find((item) => item.id === e.id)?.status, 'rejected')
  await call(f.teacher, 'post', `/extensions/${e.id}/decision`, { status: 'approved' }, 409)
  assert.deepEqual(row('extension_requests', e.id), rejected)
})
