import { assert, db, call, fixture, test } from '../../_shared/test/_support/unified-workflows.js'

test('文件作业只接受七档大小上限，未填写时默认 250 MiB', async () => {
  const { c } = await fixture()
  const endpoint = `/courses/${c.id}/assignments`
  const body = { assignment_summary: '作业任务说明', title: '文件作业', type: 'document' }

  const defaults = await call('teacher', 'post', endpoint, body, 201)
  assert.equal(defaults.max_file_mb, 250)
  for (const limit of [10, 30, 80, 150, 250, 500, 1024]) {
    const result = await call('teacher', 'post', endpoint, { ...body, max_file_mb: limit }, 201)
    assert.equal(result.max_file_mb, limit)
  }
  for (const limit of [0, -1, 20, 50, 100, 200, 300]) {
    const result = await call('teacher', 'post', endpoint, { ...body, max_file_mb: limit }, 400)
    assert.match(result.message, /文件大小上限/)
  }

  db.prepare('UPDATE assignments SET max_file_mb=200 WHERE id=?').run(defaults.id)
  const url = '/assignments/' + defaults.id
  assert.equal((await call('teacher', 'put', url, { max_file_mb: 200 })).max_file_mb, 200)
  await call('teacher', 'put', url, { type: 'online' }, 400)
  await call('teacher', 'put', url, { max_file_mb: 250 })
  await call('teacher', 'put', url, { max_file_mb: 200 }, 400)
})

test('七档分片预检接受边界值、拒绝多一个字节，纯文字不能替代源文件', async () => {
  const { c } = await fixture()
  const work = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    { title: '源文件校验', assignment_summary: '上传文件', status: 'published' },
    201,
  )
  const url = '/assignments/' + work.id
  await call(
    'alice',
    'post',
    url + '/submission-check',
    { metadata: { content: '只有文字' }, files: [] },
    400,
  )
  for (const mb of [10, 30, 80, 150, 250, 500, 1024]) {
    await call('teacher', 'put', url, { max_file_mb: mb })
    for (const extra of [0, 1])
      await call(
        'alice',
        'post',
        url + '/submission-check',
        {
          metadata: {},
          files: [{ name: 'work.zip', role: 'source', size: mb * 1024 ** 2 + extra }],
        },
        extra ? 413 : 200,
      )
  }
})
