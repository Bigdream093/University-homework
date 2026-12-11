import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import request from 'supertest'
import { cspHeaders, reportCspViolation } from '../../../_shared/server/shared/base/csp.js'

test('CSP report endpoint handles malformed fields without logging user content', async () => {
  const app = express()
  app.post(
    '/report',
    express.json({ type: 'application/csp-report', limit: '8kb' }),
    reportCspViolation,
  )
  assert.equal(
    (
      await request(app)
        .post('/report')
        .set('Content-Type', 'application/csp-report')
        .send(JSON.stringify({ 'csp-report': { 'effective-directive': '<script>token</script>' } }))
    ).status,
    204,
  )
  assert.throws(() => cspHeaders('invalid'))
})
