import {
  app,
  assert,
  assignment,
  call,
  db,
  diskPath,
  fixture,
  fs,
  login,
  request,
  submissionAction,
  submissionItem,
  submit,
  test,
} from '../../_shared/test/_support/unified-workflows.js'

test('failed receipt transaction preserves old file and attempt count; concurrent final attempt admits one', async () => {
  const { c } = await fixture(),
    a = await assignment(c),
    token = await login('alice')
  const upload = (key, value, base = 0) =>
    request(app)
      .post('/api/assignments/' + a.id + '/submit')
      .set('Authorization', 'Bearer ' + token)
      .set('Idempotency-Key', key)
      .field('base_version', String(base))
      .attach('file', Buffer.from(value), { filename: 'answer.txt' })
  const first = await upload('rollback-original', 'original')
  assert.equal(first.status, 201)
  const old = db.prepare('SELECT * FROM submissions WHERE id=?').get(first.body.id)
  db.exec(
    "CREATE TRIGGER reject_receipt BEFORE INSERT ON submission_receipts BEGIN SELECT RAISE(ABORT,'test receipt failure'); END",
  )
  try {
    const failed = await upload('rollback-failure', 'new', 1)
    assert.equal(failed.status, 500)
    const row = db.prepare('SELECT * FROM submissions WHERE id=?').get(first.body.id)
    assert.deepEqual(row, old)
    assert.equal(fs.readFileSync(diskPath(old.file_url), 'utf8'), 'original')
  } finally {
    db.exec('DROP TRIGGER reject_receipt')
  }
  await submissionAction('teacher', 'grade', a.id, first.body.api_base, {
    score: 99,
    comment: '评分后锁定',
  })
  const final = await assignment(c, { allow_resubmit_count: 0 })
  const race = await Promise.all([
    submit('alice', final, 'final-attempt-one'),
    submit('alice', final, 'final-attempt-two'),
  ])
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409])
  assert.equal(
    db.prepare('SELECT submit_count FROM submissions WHERE assignment_id=?').get(final.id)
      .submit_count,
    1,
  )
})

test('已评分提交锁定学生自行修改，教师退回后更正不占自行重交额度', async () => {
  const { c } = await fixture(),
    a = await assignment(c, { allow_resubmit_count: 1 })
  const first = await submit('alice', a, 'graded-lock-first')
  assert.equal(first.status, 201, first.text)
  const second = await submit('alice', a, 'graded-lock-second', '主动重交', 1)
  assert.equal(second.status, 201, second.text)
  assert.equal(second.body.submit_count, 2)
  assert.equal(second.body.resubmit_count, 1)
  await submissionAction('teacher', 'grade', a.id, second.body.api_base, {
    score: 88,
    comment: '已批改',
  })
  const blocked = await submit('alice', a, 'graded-lock-blocked', '擅自修改', 2)
  assert.equal(blocked.status, 400, blocked.text)
  assert.match(blocked.text, /已经评分/)
  const locked = db
    .prepare('SELECT score,status,submit_count,resubmit_count FROM submissions WHERE id=?')
    .get(second.body.id)
  assert.equal(locked.score, 88)
  assert.equal(locked.status, 'graded')
  assert.equal(locked.submit_count, 2)
  assert.equal(locked.resubmit_count, 1)
  const returned = await call('teacher', 'post', `/assignments/${a.id}/batch-return`, {
    returned_reason: '请按意见修改',
    items: [
      {
        ...submissionItem(second.body.api_base),
        expected_status: 'graded',
        expected_grade_version: 1,
        expected_submit_count: 2,
      },
    ],
  })
  assert.equal(returned.success_count, 1)
  const corrected = await submit('alice', a, 'graded-lock-corrected', '按意见修改', 2)
  assert.equal(corrected.status, 201, corrected.text)
  assert.equal(corrected.body.status, 'submitted')
  assert.equal(corrected.body.submit_count, 3)
  const history = await call('alice', 'get', second.body.api_base + '/history')
  assert.deepEqual(history.map((row) => row.was_returned), [0, 1, 0])
  assert.equal(corrected.body.resubmit_count, 1)
  assert.equal(
    db.prepare('SELECT score,status FROM submissions WHERE id=?').get(second.body.id).score,
    null,
  )
})
