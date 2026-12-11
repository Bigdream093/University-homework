import { app, assert, call, fixture, login, request, test } from './_support/unified-workflows.js'

test('F13 assignment extension whitelist: strict input rules, per-assignment rejection and 20MiB upload limit', async () => {
  const { c } = await fixture()
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '符号非法',
      type: 'document',
      allowed_extensions: 'dwg; exe!!',
    },
    400,
  )
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '全局白名单外',
      type: 'document',
      allowed_extensions: 'exe',
    },
    400,
  )
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '超长后缀',
      type: 'document',
      allowed_extensions: 'abcdefghijklmnop',
    },
    400,
  )
  // 在线作答作业带后缀字段：忽略并存储为不限制
  const ignored = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '在线作答带后缀',
      type: 'online',
      allowed_extensions: 'dwg',
    },
    201,
  )
  assert.equal(ignored.allowed_extensions, null)
  const doc = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '限后缀作业',
      type: 'document',
      status: 'published',
      allow_resubmit_count: -1,
      deadline: '2099-01-01 00:00:00',
      max_file_mb: 10,
      allowed_extensions: 'DWG, .zip ,.zip',
    },
    201,
  )
  assert.equal(doc.allowed_extensions, 'dwg,zip')
  const bad = await request(app)
    .post('/api/assignments/' + doc.id + '/submit')
    .set('Authorization', 'Bearer ' + (await login('alice')))
    .set('Idempotency-Key', 'ext-bad-key')
    .attach('file', Buffer.from('x'), { filename: 'photo.png' })
  assert.equal(bad.status, 400, bad.text)
  assert.match(bad.body.message, /dwg/)
  const good = await request(app)
    .post('/api/assignments/' + doc.id + '/submit')
    .set('Authorization', 'Bearer ' + (await login('alice')))
    .set('Idempotency-Key', 'ext-good-key')
    .attach('file', Buffer.from('x'), { filename: 'part.zip' })
  assert.equal(good.status, 201, good.text)
  const changedRules = await call('teacher', 'put', '/assignments/' + doc.id, {
    allowed_extensions: 'dwg',
  })
  assert.equal(changedRules.allowed_extensions, 'dwg')
  const small = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '二十兆作业',
      type: 'document',
      status: 'published',
      allow_resubmit_count: -1,
      deadline: '2099-01-01 00:00:00',
      max_file_mb: 20,
      allowed_extensions: 'zip',
    },
    201,
  )
  const oversize = await request(app)
    .post('/api/assignments/' + small.id + '/submit')
    .set('Authorization', 'Bearer ' + (await login('bob')))
    .set('Idempotency-Key', 'size-key')
    .attach('file', Buffer.alloc(21 * 1024 * 1024), { filename: 'big.zip' })
  assert.equal(oversize.status, 413, oversize.text)
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    { assignment_summary: '作业任务说明', title: '图片类型', type: 'image' },
    400,
  )
})
