import { app, assert, request, test } from './_support/server-rule-api.js'

test('公开策略提供浏览器所需参数，不泄露密钥或存储路径', async () => {
  const { body } = await request(app).get('/api/client-policy').expect(200)
  assert.equal(body.chunkBytes, 8 * 1024 * 1024)
  assert.equal(body.requiredAnswerMaxChars, 5000)
  assert.deepEqual(body.previewExtensions, ['jpg', 'jpeg', 'png'])
  assert.doesNotMatch(JSON.stringify(body), /jwtSecret|isolated-rule|uploadDir|dataDir/)
})
