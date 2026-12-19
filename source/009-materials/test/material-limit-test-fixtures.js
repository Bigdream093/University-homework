import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import request from 'supertest'

import { loginForTest } from '../../_app/test/server/helpers/auth.js'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-material-limit-'))

process.env.NODE_ENV = 'test'

process.env.JWT_SECRET = 'material-limit-test'

process.env.DATA_DIR = dir

process.env.UPLOAD_DIR = path.join(dir, 'uploads')

process.env.MATERIAL_UPLOAD_MAX_MB = '1'

const { app } = await import('../../_app/server/src/server.js')

const { db } = await import('../../_app/server/src/database/db.js')

after(() => {
  db.close()
  fs.rmSync(dir, { recursive: true, force: true })
})

export { test, after, assert, fs, os, path, request, loginForTest, dir, app, db }
