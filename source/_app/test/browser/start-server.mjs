import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-browser-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  CSP_MODE: 'enforce',
  TZ: 'Asia/Shanghai',
  PORT: process.env.BROWSER_TEST_PORT || '12345',
  JWT_SECRET: 'browser-tests-isolated-only-secret-123456789',
  DATA_DIR: directory,
  UPLOAD_DIR: path.join(directory, 'uploads'),
})
const { config } = await import('../../server/src/config.js')
if (process.env.BROWSER_TEST_WEB_DIST) config.webDist = process.env.BROWSER_TEST_WEB_DIST
const { app, configureHttpServer } = await import('../../server/src/server.js')
const server = configureHttpServer(app.listen(config.port, '127.0.0.1'))
function stop() {
  server.close(() => process.exit(0))
  server.closeAllConnections()
}
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, stop)
const { db } = await import('../../server/src/database/db.js')
process.once('exit', () => {
  if (db.open) db.close()
  fs.rmSync(directory, { recursive: true, force: true })
})
