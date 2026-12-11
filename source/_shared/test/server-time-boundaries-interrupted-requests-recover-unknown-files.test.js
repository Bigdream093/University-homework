import {
  app,
  assert,
  assignment,
  db,
  diskPath,
  fixture,
  fs,
  isLate,
  login,
  nowText,
  path,
  quarantineOrphans,
  recoverOperations,
  request,
  test,
  validTime,
} from './_support/unified-workflows.js'

test('time boundaries, interrupted requests recover and unknown files quarantine without deleting referenced files', async () => {
  const { c } = await fixture()
  const a = await assignment(c)
  const uploaded = await request(app)
    .post('/api/assignments/' + a.id + '/submit')
    .set('Authorization', 'Bearer ' + (await login('alice')))
    .attach('file', Buffer.from('referenced fixture'), {
      filename: 'referenced.txt',
    })
  assert.equal(uploaded.status, 201, uploaded.text)
  assert.equal(isLate('2026-08-31 12:00:00', '2026-08-31 12:00:00'), 0)
  assert.equal(isLate('2026-08-31 12:00:00', '2026-08-31 12:00:01'), 1)
  assert.equal(validTime('2026-02-30 12:00:00'), false)
  const at = nowText(),
    china = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date())
  assert.equal(at.slice(0, 16), china.slice(0, 16))
  const stage = path.join(process.env.UPLOAD_DIR, 'interrupted.txt')
  fs.writeFileSync(stage, 'partial')
  db.prepare(
    "INSERT INTO operation_requests(actor_id,kind,target_id,request_id,state,file_path,owner,created_at,updated_at) VALUES(1,'submission',999,'crash-test','processing',?,'previous-process',?,?)",
  ).run(stage, at, at)
  recoverOperations()
  assert.equal(
    db.prepare("SELECT state FROM operation_requests WHERE request_id='crash-test'").get().state,
    'failed',
  )
  assert.equal(fs.existsSync(stage), false)
  const unknown = path.join(process.env.UPLOAD_DIR, 'legacy-orphan.txt')
  fs.writeFileSync(unknown, 'preserve')
  fs.utimesSync(unknown, new Date('2020-01-01'), new Date('2020-01-01'))
  const refs = db
    .prepare(
      "SELECT file_url FROM submission_history WHERE submission_id=? AND file_state='available'",
    )
    .all(uploaded.body.id)
    .map((x) => x.file_url)
    .filter(Boolean)
    .map(diskPath)
  assert.equal(refs.length, 1, '必须自行准备非空的存活引用')
  for (const file of refs) {
    assert.equal(fs.readFileSync(file, 'utf8'), 'referenced fixture')
    fs.utimesSync(file, new Date('2020-01-01'), new Date('2020-01-01'))
  }
  const result = await quarantineOrphans()
  assert.ok(result.quarantined >= 1)
  assert.equal(result.retention_days, 30)
  assert.ok(refs.every((p) => fs.existsSync(p)))
  for (const file of refs) assert.equal(fs.readFileSync(file, 'utf8'), 'referenced fixture')
  const q = db
    .prepare('SELECT quarantine_path FROM storage_quarantine WHERE original_path=?')
    .get('legacy-orphan.txt')
  assert.ok(q, '孤儿文件应进入隔离区')
  assert.equal(fs.readFileSync(diskPath(q.quarantine_path), 'utf8'), 'preserve')
})
