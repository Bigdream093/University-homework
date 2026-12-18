import {
  app,
  assert,
  call,
  fixture,
  login,
  request,
  submissionRows,
  test,
} from './_support/unified-workflows.js'

test('teacher may change submission requirements without hiding earlier work', async () => {
  const { c } = await fixture()
  const assignmentRow = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '原要求',
      type: 'document',
      status: 'published',
      allow_resubmit_count: -1,
      max_file_mb: 250,
      allowed_extensions: 'dwg',
    },
    201,
  )
  const submitted = await request(app)
    .post('/api/assignments/' + assignmentRow.id + '/submit')
    .set('Authorization', 'Bearer ' + (await login('alice')))
    .set('Idempotency-Key', 'requirements-before-change')
    .attach('file', Buffer.from('old drawing'), { filename: '成果.dwg' })
  assert.equal(submitted.status, 201, submitted.text)
  const changed = await call('teacher', 'put', '/assignments/' + assignmentRow.id, {
    title: '新要求',
    description: '之后改为追加提交',
    type: 'document',
    submission_mode: 'append',
    max_file_mb: 10,
    total_score: 60,
    require_preview_image: false,
  })
  assert.equal(changed.type, 'document')
  assert.equal(changed.total_score, 60)
  const rows = await submissionRows('teacher', assignmentRow.id),
    alice = rows.find((row) => row.username === 'alice')
  assert.equal(alice.id, submitted.body.id)
  assert.equal(alice.files.length, 1)
  assert.ok(alice.files[0].file_name.endsWith('.dwg'))
})
