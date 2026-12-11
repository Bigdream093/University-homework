import {
  PNG_1PX,
  app,
  assert,
  assignment,
  call,
  db,
  fixture,
  login,
  request,
  submissionRows,
  submitWithPreviews,
  test,
} from './_support/unified-workflows.js'

test('预览原图内嵌响应与明确下载兼容，缩略图存在但原文件缺失时返回可辨认的错误', async () => {
  const { c } = await fixture()
  const a = await assignment(c, {
    type: 'document',
    require_preview_image: 1,
    preview_max_count: 2,
  })
  const uploaded = await submitWithPreviews('alice', a, 'inline-preview-' + c.id, [PNG_1PX])
  assert.equal(uploaded.status, 201, uploaded.text)
  const rows = await submissionRows('teacher', a.id)
  const preview = rows.find((row) => row.id === uploaded.body.id).previews[0]
  const token = await login('teacher')
  const inline = await request(app)
    .get(preview.preview)
    .set('Authorization', 'Bearer ' + token)
  assert.equal(inline.status, 200)
  assert.match(inline.headers['content-type'], /^image\/png/)
  assert.equal(inline.headers['content-disposition'], 'inline')
  assert.deepEqual(inline.body, PNG_1PX)
  const download = await request(app)
    .get(preview.preview + '?download=1')
    .set('Authorization', 'Bearer ' + token)
  assert.match(download.headers['content-disposition'], /^attachment/)
  const stored = db.prepare('SELECT * FROM submission_preview_images WHERE id=?').get(preview.id)
  db.prepare('UPDATE submission_preview_images SET file_url=? WHERE id=?').run(
    'previews/nonexistent-original.png',
    preview.id,
  )
  try {
    const { tickets } = await call('teacher', 'post', '/previews/view-ticket', {
      ids: [preview.id],
    })
    assert.ok(tickets[preview.id])
    const thumbnail = await request(app).get(tickets[preview.id].thumbnail)
    assert.equal(thumbnail.status, 200)
    const missing = await request(app).get(tickets[preview.id].file)
    assert.equal(missing.status, 404)
    assert.match(missing.body.message, /预览图文件不存在/)
  } finally {
    db.prepare('UPDATE submission_preview_images SET file_url=? WHERE id=?').run(
      stored.file_url,
      preview.id,
    )
  }
})
