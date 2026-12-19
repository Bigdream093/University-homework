import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import request from 'supertest'

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-server-rules-'))

Object.assign(process.env, {
  NODE_ENV: 'test',
  TZ: 'Asia/Shanghai',
  JWT_SECRET: 'isolated-rule-api-test-only',
  DATA_DIR: directory,
  UPLOAD_DIR: path.join(directory, 'uploads'),
})

const { app } = await import('../../../_app/server/src/server.js')

const { db } = await import('../../../_app/server/src/database/db.js')

after(() => {
  db.close()
  const resolved = path.resolve(directory)
  assert.equal(path.dirname(resolved), path.resolve(os.tmpdir()))
  assert(path.basename(resolved).startsWith('course-assistant-server-rules-'))
  fs.rmSync(resolved, { recursive: true, force: true })
})

const teacher = (
  await request(app).post('/api/auth/login').send({ username: 'teacher', password: '123456' })
).body.token

const course = (
  await request(app)
    .post('/api/courses')
    .set('Authorization', 'Bearer ' + teacher)
    .send({ group_enabled: true, name: '规则接口隔离课程' })
).body

await request(app)
  .post('/api/courses/' + course.id + '/students')
  .set('Authorization', 'Bearer ' + teacher)
  .send({ username: 'rule-student', name: '规则学生' })
  .expect(201)

const student = (
  await request(app).post('/api/auth/login').send({ username: 'rule-student', password: '123456' })
).body.token

const call = (token, method, url) =>
  request(app)
    [method]('/api' + url)
    .set('Authorization', 'Bearer ' + token)

export {
  test,
  after,
  assert,
  fs,
  os,
  path,
  request,
  directory,
  app,
  db,
  teacher,
  course,
  student,
  call,
}
