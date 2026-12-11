import {
  JPEG_1PX,
  PNG_1PX,
  app,
  assert,
  call,
  db,
  diskPath,
  fixture,
  fs,
  login,
  request,
  submissionRows,
  submitWithPreviews,
  test,
  tokens,
} from './_support/unified-workflows.js'

test('F14 preview images: required, magic-byte validated, counted, replaced on overwrite, access controlled', async () => {
  const { c } = await fixture()
  // 配置校验：张数越界 400；未开启时提交预览图被拒
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '张数越界',
      type: 'document',
      preview_max_count: 11,
    },
    400,
  )
  const plain = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '不要求预览',
      type: 'document',
      status: 'published',
      allow_resubmit_count: -1,
      deadline: '2099-01-01 00:00:00',
    },
    201,
  )
  assert.equal(plain.require_preview_image, 0)
  await submitWithPreviews('alice', plain, 'plain-with-preview', [PNG_1PX]).then((r) =>
    assert.equal(r.status, 400, r.text),
  )
  // 开启预览：缺图拒收
  const doc = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '要求预览',
      type: 'document',
      status: 'published',
      allow_resubmit_count: -1,
      deadline: '2099-01-01 00:00:00',
      max_file_mb: 200,
      allowed_extensions: 'dwg',
      require_preview_image: true,
      preview_max_count: 2,
    },
    201,
  )
  assert.equal(doc.require_preview_image, 1)
  const noPreview = await request(app)
    .post('/api/assignments/' + doc.id + '/submit')
    .set('Authorization', 'Bearer ' + (await login('alice')))
    .set('Idempotency-Key', 'prev-none')
    .attach('file', Buffer.from('x'), { filename: 'a.dwg' })
  assert.equal(noPreview.status, 400, noPreview.text)
  assert.match(noPreview.body.message, /预览/)
  // 伪造 png（文本）被魔数校验拒绝；真实 png/jpeg 通过
  const fake = await submitWithPreviews('alice', doc, 'prev-fake', [Buffer.from('not-a-png')])
  assert.equal(fake.status, 400, fake.text)
  assert.match(fake.body.message, /真实的 JPG\/PNG/)
  const ok = await submitWithPreviews('alice', doc, 'prev-ok-key', [PNG_1PX, JPEG_1PX])
  assert.equal(ok.status, 201, ok.text)
  assert.equal(ok.body.preview_count, 2)
  // 超出上限
  const overCount = await submitWithPreviews('bob', doc, 'prev-cnt-key', [
    PNG_1PX,
    JPEG_1PX,
    PNG_1PX,
  ])
  assert.equal(overCount.status, 400, overCount.text)
  // 超过 20M
  const oversize = await submitWithPreviews('bob', doc, 'prev-size-key', [
    Buffer.alloc(21 * 1024 * 1024, 0x89),
  ])
  assert.equal(oversize.status, 413, oversize.text)
  // 缩略图已生成；列表接口返回图片组（按 sort_order）
  const historyId = db
    .prepare('SELECT id FROM submission_history WHERE submission_id=? ORDER BY id DESC')
    .get(ok.body.id).id
  const previews = await call('alice', 'get', '/submission-history/' + historyId + '/previews')
  assert.equal(previews.length, 2)
  assert.deepEqual(
    previews.map((p) => p.sort_order),
    [0, 1],
  )
  assert.ok(
    previews[0].thumbnail_url && previews[0].mime_type === 'image/png' && previews[0].width === 1,
  )
  // 缩略图与原图访问；他人无权访问
  const thumb = await request(app)
    .get(previews[0].thumbnail_url.replace('/api', '/api'))
    .set('Authorization', 'Bearer ' + (await login('alice')))
  assert.equal(thumb.status, 200)
  const original = await request(app)
    .get(previews[0].file_url)
    .set('Authorization', 'Bearer ' + (await login('alice')))
  assert.equal(original.status, 200)
  // 图片票据仍绑定签发用户；账号停用后不能继续匿名读取。
  const ticketResponse = await request(app)
    .post('/api/previews/view-ticket')
    .set('Authorization', 'Bearer ' + (await login('alice')))
    .send({ ids: [previews[0].id, 999999999] })
  assert.equal(ticketResponse.status, 200, ticketResponse.text)
  assert.match(ticketResponse.headers['server-timing'], /preview_access;dur=/)
  assert.match(ticketResponse.headers['server-timing'], /preview_tickets;dur=/)
  const ticket = ticketResponse.body
  assert.equal(ticket.tickets[999999999], undefined)
  const urls = ticket.tickets[previews[0].id]
  const ticketThumb = await request(app).get(urls.thumbnail)
  const ticketOriginal = await request(app).get(urls.file)
  assert.equal(ticketThumb.status, 200)
  assert.equal(ticketThumb.headers['x-preview-variant'], 'thumbnail')
  assert.match(ticketThumb.headers['server-timing'], /preview_access;dur=/)
  assert.match(ticketThumb.headers['server-timing'], /preview_thumbnail;dur=/)
  assert.equal(ticketThumb.headers['content-type'], thumb.headers['content-type'])
  assert.deepEqual(ticketThumb.body, thumb.body)
  assert.equal(ticketOriginal.status, 200)
  assert.equal(
    ticketOriginal.headers['content-disposition'],
    original.headers['content-disposition'],
  )
  assert.deepEqual(ticketOriginal.body, original.body)
  const storedPreview = db
    .prepare('SELECT file_url,thumbnail_url FROM submission_preview_images WHERE id=?')
    .get(previews[0].id)
  try {
    for (const thumbnail of [null, 'missing-thumbnail.jpg']) {
      db.prepare('UPDATE submission_preview_images SET thumbnail_url=? WHERE id=?').run(
        thumbnail,
        previews[0].id,
      )
      const directFallback = await request(app)
        .get(previews[0].thumbnail_url)
        .set('Authorization', 'Bearer ' + (await login('alice')))
      const ticketFallback = await request(app).get(urls.thumbnail)
      for (const response of [directFallback, ticketFallback]) {
        assert.equal(response.status, 200)
        assert.match(response.headers['content-type'], /^image\/jpeg/)
        assert.equal(response.headers['content-disposition'], undefined)
        assert.equal(response.headers['x-content-type-options'], 'nosniff')
        assert.equal(response.headers['x-preview-variant'], 'thumbnail')
        assert.deepEqual(response.body.subarray(0, 3), Buffer.from([255, 216, 255]))
      }
      assert.deepEqual(directFallback.body, ticketFallback.body)
      const generated = db
        .prepare('SELECT thumbnail_url FROM submission_preview_images WHERE id=?')
        .get(previews[0].id).thumbnail_url
      assert.ok(generated && generated !== thumbnail)
      assert.ok(fs.existsSync(diskPath(generated)))
    }
    db.prepare('UPDATE submission_preview_images SET thumbnail_url=?,file_url=? WHERE id=?').run(
      storedPreview.thumbnail_url,
      'missing-original.png',
      previews[0].id,
    )
    assert.equal((await request(app).get(urls.thumbnail)).status, 200)
    assert.equal((await request(app).get(urls.file)).status, 404)
  } finally {
    db.prepare('UPDATE submission_preview_images SET thumbnail_url=?,file_url=? WHERE id=?').run(
      storedPreview.thumbnail_url,
      storedPreview.file_url,
      previews[0].id,
    )
  }
  db.prepare("UPDATE users SET status='inactive' WHERE username='alice'").run()
  const disabledTicket = await request(app).get(ticket.tickets[previews[0].id].thumbnail)
  assert.equal(disabledTicket.status, 401)
  db.prepare("UPDATE users SET status='active' WHERE username='alice'").run()
  await call('bob', 'get', '/submission-previews/' + previews[0].id + '/file', undefined, 403)
  await call('alice', 'get', '/submission-previews/99999/file', undefined, 404)
  const aliceId = db.prepare("SELECT id FROM users WHERE username='alice'").get().id
  await call('teacher', 'post', '/students/' + aliceId + '/reset-password')
  assert.equal((await request(app).get(urls.file)).status, 401)
  delete tokens.alice
  const freshTicket = await call('alice', 'post', '/previews/view-ticket', {
    ids: [previews[0].id],
  })
  assert.equal((await request(app).get(freshTicket.tickets[previews[0].id].file)).status, 200)
  // 回执快照包含图片清单
  const receipt = await call('alice', 'get', ok.body.api_base + '/receipts')
  assert.equal(receipt[0].snapshot.preview_count, 2)
  assert.equal(receipt[0].snapshot.previews.length, 2)
  // 覆盖模式：重新提交替换整组图片，旧行 replaced
  const ok2 = await submitWithPreviews('alice', doc, 'prev-ok-2', [PNG_1PX], 1)
  assert.equal(ok2.status, 201, ok2.text)
  const firstHistoryIdForOld = db
    .prepare('SELECT id FROM submission_history WHERE submission_id=? ORDER BY id ASC LIMIT 1')
    .get(ok.body.id).id
  const oldStates = db
    .prepare(
      'SELECT p.file_state FROM submission_preview_images p WHERE p.submission_history_id=? ORDER BY p.id',
    )
    .all(firstHistoryIdForOld)
  assert.deepEqual([...new Set(oldStates.map((r) => r.file_state))], ['replaced'])
  const latestHistory = db
    .prepare('SELECT id FROM submission_history WHERE submission_id=? ORDER BY id DESC')
    .get(ok2.body.id).id
  assert.equal(
    (await call('alice', 'get', '/submission-history/' + latestHistory + '/previews')).length,
    1,
  )
  // 已有提交后允许修改预览要求，原提交仍可读取。
  await call('teacher', 'put', '/assignments/' + doc.id, {
    require_preview_image: false,
    preview_max_count: 1,
  })
  assert.equal((await submissionRows('teacher', doc.id))[0].preview_count, 1)
  await call('teacher', 'put', '/assignments/' + doc.id, {
    require_preview_image: true,
    preview_max_count: 3,
  })
  // 未要求预览的老作业默认为 0，正常编辑
  await call('teacher', 'put', '/assignments/' + plain.id, {
    title: '改名不报错',
  })
})
