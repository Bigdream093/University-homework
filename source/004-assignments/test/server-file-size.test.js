import { assert, call, fixture, test } from '../../_shared/test/_support/unified-workflows.js'

test('文件作业只接受七档大小上限，未填写时默认 200 MiB', async () => {
  const { c } = await fixture()
  const endpoint = `/courses/${c.id}/assignments`
  const body = { assignment_summary: '作业任务说明', title: '文件作业', type: 'document' }

  const defaults = await call('teacher', 'post', endpoint, body, 201)
  assert.equal(defaults.max_file_mb, 200)
  for (const limit of [10, 20, 50, 100, 200, 500, 1024]) {
    const result = await call('teacher', 'post', endpoint, { ...body, max_file_mb: limit }, 201)
    assert.equal(result.max_file_mb, limit)
  }
  for (const limit of [30, 300]) {
    const result = await call('teacher', 'post', endpoint, { ...body, max_file_mb: limit }, 400)
    assert.match(result.message, /文件大小上限/)
  }
})
