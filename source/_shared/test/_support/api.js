import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import bcrypt from 'bcryptjs'

import request from 'supertest'

import ExcelJS from 'exceljs'

import { loginForTest } from '../../../_app/test/server/helpers/auth.js'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-api-'))

process.env.NODE_ENV = 'test'

process.env.JWT_SECRET = 'test-secret'

process.env.DATA_DIR = dataDir

process.env.UPLOAD_DIR = path.join(dataDir, 'uploads')

fs.mkdirSync(process.env.UPLOAD_DIR, { recursive: true })

const { app } = await import('../../../_app/server/src/server.js')

const { db } = await import('../../../_app/server/src/database/db.js')

db.prepare(`INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?,'student')`).run(
  '20260001',
  bcrypt.hashSync('123456', 4),
  '演示学生',
)

after(() => {
  db.close()
  fs.rmSync(dataDir, { recursive: true, force: true })
})

const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `期望 ${expected}，实际 ${actual}`)

export {
  test,
  after,
  assert,
  fs,
  os,
  path,
  bcrypt,
  request,
  ExcelJS,
  loginForTest,
  dataDir,
  app,
  db,
  near,
}
