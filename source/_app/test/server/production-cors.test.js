import { assert, execFileSync, fs, os, path, test } from './_support/migration.js'

const cwd = path.resolve(import.meta.dirname, '../../server')

function runProduction(code, CORS_ORIGINS) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-cors-'))
  try {
    return execFileSync(process.execPath, ['--input-type=module', '-e', code], {
      cwd,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        TZ: 'Asia/Shanghai',
        JWT_SECRET: 'isolated-cors-regression-secret-only',
        PORT: '0',
        DATA_DIR: dataDir,
        UPLOAD_DIR: path.join(dataDir, 'uploads'),
        CORS_ORIGINS,
      },
      stdio: 'pipe',
      timeout: 15_000,
    })
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true })
  }
}

test('生产同源部署可访问 API，空白名单不返回跨域许可', () => {
  runProduction(
    `
    import assert from 'node:assert/strict'
    import request from 'supertest'
    import { app } from './src/server.js'
    await request(app).get('/api/health').expect(200)
    const crossOrigin = await request(app).get('/api/health')
      .set('Origin', 'http://other.example.org').expect(200)
    assert.equal(crossOrigin.headers['access-control-allow-origin'], undefined)
    process.exit(0)
    `,
    '',
  )
})

test('生产白名单只允许列出的精确来源和端口，并支持预检', () => {
  runProduction(
    `
    import assert from 'node:assert/strict'
    import request from 'supertest'
    import { app } from './src/server.js'
    const allowed = 'http://teacher.example.org:8443'
    await request(app).options('/api/health')
      .set('Origin', allowed)
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'Authorization')
      .expect(204)
      .expect('Access-Control-Allow-Origin', allowed)
      .expect('Access-Control-Allow-Headers', 'Authorization')
    for (const origin of ['http://teacher.example.org', 'http://other.example.org', 'null']) {
      const response = await request(app).get('/api/health').set('Origin', origin).expect(200)
      assert.equal(response.headers['access-control-allow-origin'], undefined)
    }
    process.exit(0)
    `,
    ' http://class.example.org, http://teacher.example.org:8443/ ',
  )
})

test('生产拒绝通配符、缺少协议的域名和带路径的跨域配置', () => {
  for (const value of [
    '*',
    'https://class.example.org',
    'http://*.example.org',
    'class.example.org',
    'http://class.example.org/api',
  ]) {
    assert.throws(() => runProduction("await import('./src/config.js')", value), /CORS_ORIGINS/)
  }
})
