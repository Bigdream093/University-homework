import {
  assert,
  assignment,
  call,
  db,
  fixture,
  submissionAction,
  submissionItem,
  submit,
  test,
} from './_support/unified-workflows.js'

test('F06/F07/F10 retry keeps grade/count/receipt, actual bytes fingerprint, extension only changes future submissions', async () => {
  const { c } = await fixture(),
    a = await assignment(c, { deadline: '2020-01-01 00:00:00' })
  const first = await submit('alice', a, 'receipt-test-key')
  assert.equal(first.status, 201, first.text)
  assert.equal(first.body.is_late, 1)
  assert.equal(first.body.file_url, undefined)
  await submissionAction('teacher', 'grade', a.id, first.body.api_base, {
    score: 90,
    comment: '教师私密评语',
  })
  const repeated = await submit('alice', a, 'receipt-test-key')
  assert.equal(repeated.status, 200, repeated.text)
  assert.equal(
    db.prepare('SELECT score,submit_count FROM submissions WHERE id=?').get(first.body.id).score,
    90,
  )
  assert.equal((await call('alice', 'get', first.body.api_base + '/receipts')).length, 1)
  const changed = await submit('alice', a, 'receipt-test-key', '不同内容')
  assert.equal(changed.status, 409)
  const e = await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/extensions',
    { reason: '私人延期理由', requested_deadline: '2099-01-01 00:00:00' },
    201,
  )
  await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/extensions',
    { reason: '重复', requested_deadline: '2099-01-02 00:00:00' },
    409,
  )
  await call('teacher', 'post', '/extensions/' + e.id + '/decision', {
    status: 'approved',
    approved_deadline: '2099-01-01 00:00:00',
  })
  await call('alice', 'post', '/extensions/' + e.id + '/withdraw', {}, 409)
  await call('teacher', 'post', `/assignments/${a.id}/batch-return`, {
    returned_reason: '请按延期后的截止时间修改后重交',
    items: [
      {
        ...submissionItem(first.body.api_base),
        expected_status: 'graded',
        expected_grade_version: 1,
        expected_submit_count: 1,
      },
    ],
  })
  const second = await submit('alice', a, 'receipt-second-key', '第二次答案', 1)
  assert.equal(second.status, 201, second.text)
  assert.equal(second.body.is_late, 0)
  const r = await call('alice', 'get', first.body.api_base + '/receipts')
  assert.equal(r.length, 2)
  const versions = await call('alice', 'get', first.body.api_base + '/history')
  assert.deepEqual(
    versions.map((v) => v.receipt_no),
    r.map((v) => v.receipt_no),
  )
  assert.deepEqual(
    versions.map((v) => v.submit_count),
    [2, 1],
  )
  assert.equal(versions[0].effective_deadline, r[0].snapshot.effective_deadline)
  assert.ok(versions.every((v) => !('file_url' in v) && !('snapshot_json' in v)))
  db.prepare('DELETE FROM submission_receipts WHERE receipt_no=?').run(r[1].receipt_no)
  const legacy = await call('alice', 'get', first.body.api_base + '/history')
  assert.equal(legacy.length, 2)
  assert.equal(legacy[1].receipt_no, null)
  assert.equal(legacy[0].receipt_no, r[0].receipt_no)
  assert.equal(r[1].snapshot.is_late, true)
  assert.equal(r[0].snapshot.extension.id, e.id)
  assert.equal(
    (await call('alice', 'get', '/assignments/' + a.id + '/my-submission')).score,
    undefined,
  )
  await call(
    'teacher',
    'delete',
    '/courses/' +
      c.id +
      '/students/' +
      db.prepare("SELECT id FROM users WHERE username='alice'").get().id,
  )
  for (const url of [
    first.body.api_base + '/file',
    first.body.api_base + '/history',
    first.body.api_base + '/receipts',
  ])
    await call('alice', 'get', url, undefined, 404)
  for (const url of [
    '/assignments/' + a.id + '/extensions',
    '/assignments/' + a.id + '/my-submission',
  ])
    await call('alice', 'get', url, undefined, 403)
  await call('teacher', 'get', first.body.api_base + '/receipts', undefined, 404)
})
