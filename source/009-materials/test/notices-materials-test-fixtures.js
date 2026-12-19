import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import bcrypt from 'bcryptjs'

import request from 'supertest'

import { loginForTest } from '../../_app/test/server/helpers/auth.js'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-content-'))

process.env.NODE_ENV = 'test'

process.env.JWT_SECRET = 'test-secret'

process.env.DATA_DIR = dataDir

process.env.UPLOAD_DIR = path.join(dataDir, 'uploads')

fs.mkdirSync(process.env.UPLOAD_DIR, { recursive: true })

const { app } = await import('../../_app/server/src/server.js')

const { db } = await import('../../_app/server/src/database/db.js')

const { processCleanupBatch } = await import('../../_shared/server/shared/files/storage/service.js')

const { resolveUploadPath } = await import('../../_shared/server/shared/files/storage/paths.js')

after(() => {
  db.close()
  fs.rmSync(dataDir, { recursive: true, force: true })
})

function requestAs(token, method, url) {
  return request(app)[method](url).set('Authorization', `Bearer ${token}`)
}

function getBinary(url, token) {
  return requestAs(token, 'get', url)
    .buffer(true)
    .parse((res, cb) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => cb(null, Buffer.concat(chunks)))
    })
}

async function login(username) {
  const res = await loginForTest(request, app, username)
  return res.body.token
}

async function makeCourse(token, name) {
  const res = await requestAs(token, 'post', '/api/courses').send({
    name: name || '内容测试',
    code: 'CNT',
  })
  assert.equal(res.status, 201)
  return res.body.id
}

function addTeacher(username) {
  const info = db
    .prepare(`INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?, 'teacher')`)
    .run(username, bcrypt.hashSync('123456', 10), username)
  return info.lastInsertRowid
}

export {
  test,
  after,
  assert,
  fs,
  os,
  path,
  bcrypt,
  request,
  loginForTest,
  dataDir,
  app,
  db,
  processCleanupBatch,
  resolveUploadPath,
  requestAs,
  getBinary,
  login,
  makeCourse,
  addTeacher,
}
