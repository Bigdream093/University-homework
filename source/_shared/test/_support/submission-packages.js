import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import request from 'supertest'

import { loginForTest } from '../../../_app/test/server/helpers/auth.js'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-package-'))

process.env.NODE_ENV = 'test'

process.env.JWT_SECRET = 'test-secret'

process.env.DATA_DIR = dataDir

process.env.UPLOAD_DIR = path.join(dataDir, 'uploads')

fs.mkdirSync(process.env.UPLOAD_DIR, { recursive: true })

const { app } = await import('../../../_app/server/src/server.js')

const { db } = await import('../../../_app/server/src/database/db.js')

const { processCleanupBatch } = await import('../../server/shared/files/storage/service.js')

const diskPath = (key) => path.join(process.env.UPLOAD_DIR, key)

after(() => {
  db.close()
  fs.rmSync(dataDir, { recursive: true, force: true })
})

function getBinary(url, token) {
  return request(app)
    .get(url)
    .set('Authorization', `Bearer ${token}`)
    .buffer(true)
    .parse((res, cb) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => cb(null, Buffer.concat(chunks)))
    })
}

function zipEntryNames(buffer) {
  const names = []
  let eocd = -1
  for (let i = buffer.length - 22; i >= 0; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) return names
  const count = buffer.readUInt16LE(eocd + 10)
  let offset = buffer.readUInt32LE(eocd + 16)
  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break
    const nameLen = buffer.readUInt16LE(offset + 28)
    names.push(buffer.toString('utf8', offset + 46, offset + 46 + nameLen))
    offset += 46 + nameLen + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32)
  }
  return names
}

async function teacherLogin() {
  const res = await loginForTest(request, app, 'teacher')
  return res.body.token
}

async function makeCourse(token) {
  const res = await request(app)
    .post('/api/courses')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: `打包测试-${Date.now()}`, group_enabled: true, code: 'PKG' })
  assert.equal(res.status, 201)
  return res.body.id
}

async function makeAssignment(token, courseId, mode, type = 'document') {
  const res = await request(app)
    .post(`/api/courses/${courseId}/assignments`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      assignment_summary: '作业任务说明',
      title: mode === 'append' ? '追加模式作业' : '覆盖模式作业',
      type,
      total_score: 100,
      allow_resubmit_count: -1,
      submission_mode: mode,
      status: 'published',
    })
  assert.equal(res.status, 201)
  assert.equal(res.body.submission_mode, mode)
  return res.body.id
}

async function submissionFixture(mode, type = 'document') {
  const teacherToken = await teacherLogin()
  const courseId = await makeCourse(teacherToken)
  await request(app)
    .post(`/api/courses/${courseId}/students`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ username: '20260001', name: '演示学生' })
    .expect(201)
  const assignmentId = await makeAssignment(teacherToken, courseId, mode, type)
  const login = await loginForTest(request, app, '20260001')
  return { teacherToken, studentToken: login.body.token, assignmentId }
}

export {
  test,
  after,
  assert,
  fs,
  os,
  path,
  request,
  loginForTest,
  dataDir,
  app,
  db,
  processCleanupBatch,
  diskPath,
  getBinary,
  zipEntryNames,
  teacherLogin,
  makeCourse,
  makeAssignment,
  submissionFixture,
}
