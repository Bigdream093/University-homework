import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import request from 'supertest'
import { cspHeaders, contentSecurityPolicy } from '../../../_shared/server/shared/base/csp.js'

for (const mode of ['report-only', 'enforce'])
  test('CSP response header: ' + mode, async () => {
    const app = express()
    app.use(cspHeaders(mode))
    app.get('/', (_, res) => res.send('ok'))
    const res = await request(app).get('/')
    assert.equal(
      res.headers[
        mode === 'enforce' ? 'content-security-policy' : 'content-security-policy-report-only'
      ],
      contentSecurityPolicy,
    )
    assert.match(contentSecurityPolicy, /wasm-unsafe-eval/)
    assert.ok(!contentSecurityPolicy.includes("script-src 'self' 'unsafe-inline'"))
  })
