import {
  assert,
  assignment,
  call,
  db,
  fixture,
  fs,
  groupFixture,
  path,
  purgeExpiredQuarantine,
  submissionAction,
  submissionRows,
  submit,
  test,
} from './_support/unified-workflows.js'

test('release guards cover assignment edits, deadline clearing, statistics, duplicate history id and quarantine expiry', async () => {
  const { c, alice } = await fixture(),
    a = await assignment(c),
    submitted = await submit('alice', a, 'release-guard-submit', '初稿')
  assert.equal(submitted.status, 201, submitted.text)
  await submissionAction('teacher', 'grade', a.id, submitted.body.api_base, {
    score: 90,
  })
  await call('teacher', 'put', '/assignments/' + a.id, { total_score: 89 }, 409)
  assert.equal(db.prepare('SELECT total_score FROM assignments WHERE id=?').get(a.id).total_score, 100)
  assert.equal(
    db.prepare('SELECT score FROM submissions WHERE assignment_id=?').get(a.id).score,
    90,
  )
  await call('teacher', 'put', '/assignments/' + a.id, { type: 'document' })
  assert.equal((await submissionRows('teacher', a.id))[0].files.length, 1)
  const extension = await call(
    'alice',
    'post',
    '/assignments/' + a.id + '/extensions',
    { reason: '需要更多时间', requested_deadline: '2099-01-02 00:00:00' },
    201,
  )
  const cleared = await call('teacher', 'put', '/assignments/' + a.id, {
    deadline: null,
  })
  assert.equal(cleared.cancelled_extension_count, 1)
  assert.equal(
    db.prepare('SELECT status FROM extension_requests WHERE id=?').get(extension.id).status,
    'cancelled',
  )
  const history = db
    .prepare('SELECT id FROM submission_history WHERE submission_id=?')
    .get(submitted.body.id)
  await call(
    'teacher',
    'get',
    submitted.body.api_base + `/file?history_id=${history.id}&history_id=${history.id}`,
    undefined,
    400,
  )

  const notice = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/notices',
    { title: '统计通知', content: '正文', status: 'published' },
    201,
  )
  await call('alice', 'post', '/notices/' + notice.id + '/read', {
    revision: 1,
  })
  assert.equal(
    (await call('teacher', 'get', '/courses/' + c.id + '/notices')).find(
      (row) => row.id === notice.id,
    ).read_count,
    1,
  )
  await call('teacher', 'delete', '/courses/' + c.id + '/students/' + alice)
  assert.equal(
    (await call('teacher', 'get', '/courses/' + c.id + '/notices')).find(
      (row) => row.id === notice.id,
    ).read_count,
    0,
  )
  assert.equal((await call('teacher', 'get', '/notices/' + notice.id + '/readers')).length, 0)

  const grouped = await groupFixture(),
    groupSubmission = await submit('alice', grouped.a, 'group-stat-submit', '小组答案')
  assert.equal(groupSubmission.status, 201, groupSubmission.text)
  const students = await call('teacher', 'get', '/courses/' + grouped.c.id + '/students')
  assert.equal(students.find((row) => row.username === 'alice').submission_count, 1)
  assert.equal(students.find((row) => row.username === 'bob').submission_count, 1)

  const quarantineDir = path.join(process.env.UPLOAD_DIR, '.quarantine')
  fs.mkdirSync(quarantineDir, { recursive: true })
  const expired = path.join(quarantineDir, 'expired.bin')
  fs.writeFileSync(expired, 'old')
  const quarantineId = db
    .prepare(
      "INSERT INTO storage_quarantine(original_path,quarantine_path,quarantined_at) VALUES(?,?,datetime('now','+08:00','-31 days'))",
    )
    .run(expired, expired).lastInsertRowid
  assert.equal(purgeExpiredQuarantine().removed, 1)
  assert.equal(fs.existsSync(expired), false)
  assert.ok(
    db.prepare('SELECT deleted_at FROM storage_quarantine WHERE id=?').get(quarantineId).deleted_at,
  )
})
