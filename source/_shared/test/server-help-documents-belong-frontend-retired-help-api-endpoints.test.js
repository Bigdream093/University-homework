import { app, assert, request, test } from './_support/unified-workflows.js'

test('help documents belong to the frontend; retired help API endpoints return 404', async () => {
  for (const endpoint of ['/help/public', '/help', '/help/download', '/help/student-submit']) {
    const response = await request(app).get('/api' + endpoint)
    assert.equal(response.status, 404)
    assert.equal(response.body.message, '接口不存在')
  }
})
