import { app, assert, fs, request, test } from './_support/api.js'

test('health endpoint is available', async () => {
  const response = await request(app).get('/api/health')
  assert.equal(response.status, 200)
  assert.equal(response.body.ok, true)
  const sourcePackage = JSON.parse(
    fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  )
  assert.equal(response.body.version, sourcePackage.version)
  assert.equal(response.body.build.version, sourcePackage.version)
  assert.ok(
    response.body.build.source_sha256 === null ||
      /^[a-f0-9]{64}$/.test(response.body.build.source_sha256),
  )
})
