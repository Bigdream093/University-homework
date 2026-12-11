import {
  app,
  assert,
  assignment,
  call,
  db,
  fixture,
  fs,
  login,
  path,
  processCleanupBatch,
  request,
  test,
} from './_support/unified-workflows.js'

test('F10 concurrent same key saves once; changed file bytes conflict and no failed-upload residue', async () => {
  const { c } = await fixture(),
    a = await assignment(c),
    token = await login('alice')
  const upload = (key, data, base = 0) =>
    request(app)
      .post('/api/assignments/' + a.id + '/submit')
      .set('Authorization', 'Bearer ' + token)
      .set('Idempotency-Key', key)
      .field('base_version', String(base))
      .attach('file', Buffer.from(data), { filename: 'answer.txt' })
  const results = await Promise.all([
    upload('concurrent-key', 'AAA'),
    upload('concurrent-key', 'AAA'),
  ])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 201])
  const conflict = await upload('concurrent-key', 'BBB')
  assert.equal(conflict.status, 409, conflict.text)
  const unsupported = await request(app)
    .post('/api/assignments/' + a.id + '/submit')
    .set('Authorization', 'Bearer ' + token)
    .attach('file', Buffer.from('blocked'), { filename: 'program.exe' })
  assert.equal(unsupported.status, 400)
  assert.match(unsupported.body.message, /不支持/)
  const row = db.prepare('SELECT * FROM submissions WHERE assignment_id=?').get(a.id)
  assert.equal(row.submit_count, 1)
  processCleanupBatch()
  assert.equal(fs.readdirSync(path.join(process.env.UPLOAD_DIR, '.staging')).length, 0)
  const next = await upload('second-file-key', 'CCC', 1)
  assert.equal(next.status, 201, next.text)
  processCleanupBatch()
  assert.equal(fs.existsSync(path.join(process.env.UPLOAD_DIR, row.file_url)), false)
  const receipts = await call('alice', 'get', '/submissions/' + row.id + '/receipts')
  assert.equal(receipts[1].snapshot.file_state, 'available')
  assert.equal(receipts[1].current_file_state, 'replaced')
})
