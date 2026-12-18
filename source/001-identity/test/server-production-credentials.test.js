import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ExcelJS from 'exceljs'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import { acquireInstanceLease } from '../../_app/server/src/runtime/instanceLease.js'

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'course-production-credentials-'))
const serverRoot = fileURLToPath(new URL('../../_app/server/', import.meta.url))
const env = {
  ...process.env,
  NODE_ENV: 'production',
  TZ: 'Asia/Shanghai',
  JWT_SECRET: 'isolated-credential-fixture-signing-secret',
  DATA_DIR: root,
  UPLOAD_DIR: path.join(root, 'uploads'),
}

test('production setup protects database initialization and lets students use the initial password immediately', async () => {
  let db
  try {
    const lease = acquireInstanceLease(root)
    try {
      const blocked = spawnSync(process.execPath, ['src/server.js'], {
        cwd: serverRoot,
        env,
        encoding: 'utf8',
        timeout: 10000,
      })
      assert.equal(blocked.status, 1, blocked.stderr)
      assert.match(blocked.stderr, /另一个作业管理服务实例/)
      assert.equal(fs.existsSync(path.join(root, 'homework.sqlite')), false)
    } finally {
      lease.release()
    }

    Object.assign(process.env, env)
    ;({ db } = await import('../../_app/server/src/database/db.js'))
    assert.equal(db.prepare("SELECT id FROM users WHERE role='teacher'").get(), undefined)

    const password = '123456'
    const init = spawnSync(process.execPath, ['scripts/initialize-teacher.mjs'], {
      cwd: serverRoot,
      env,
      encoding: 'utf8',
    })
    assert.equal(init.status, 0, init.stderr)

    process.env.NODE_ENV = 'test'
    const { app } = await import('../../_app/server/src/server.js')
    process.env.NODE_ENV = 'production'
    const api = request(app)
    const login = (username, password) => api.post('/api/auth/login').send({ username, password })
    const teacher = await login('teacher', password).expect(200)
    const teacherHeader = 'Bearer ' + teacher.body.token
    const legacy = jwt.sign({ id: teacher.body.user.id, auth_version: 0 }, env.JWT_SECRET)
    await api
      .get('/api/auth/session')
      .set('Authorization', 'Bearer ' + legacy)
      .expect(401)
    const course = await api
      .post('/api/courses')
      .set('Authorization', teacherHeader)
      .send({ name: '生产凭据隔离验收' })
      .expect(201)
    const roster = '/api/courses/' + course.body.id + '/students'
    const add = (username) =>
      api
        .post(roster)
        .set('Authorization', teacherHeader)
        .send({ username, name: username })
        .expect(201)
    const first = await add('fixture-one')
    const second = await add('fixture-two')
    assert.equal(first.headers['cache-control'], 'no-store')
    assert.equal(first.body.temporaryPassword, undefined)
    assert.equal(second.body.temporaryPassword, undefined)
    const importRoster = async (rows) => {
      const workbook = new ExcelJS.Workbook()
      workbook.addWorksheet('学生名单').addRows([['学号', '姓名'], ...rows])
      return api
        .post(roster + '/import')
        .set('Authorization', teacherHeader)
        .attach('file', Buffer.from(await workbook.xlsx.writeBuffer()), 'roster.xlsx')
        .expect(200)
    }
    const imported = await importRoster([
      ['imported-student', '导入学生'],
      ['teacher', '教师账号'],
    ])
    assert.equal(imported.headers['cache-control'], 'no-store')
    assert.equal(imported.body.created, 1)
    assert.equal(imported.body.joined, 1)
    assert.equal(imported.body.temporaryCredentials, undefined)
    assert.deepEqual(imported.body.failed, [{ row: 3, reason: '该账号为教师账号' }])
    const importedStudent = await login('imported-student', '123456').expect(200)
    const importedCourses = await api
      .get('/api/my/courses')
      .set('Authorization', 'Bearer ' + importedStudent.body.token)
      .expect(200)
    assert.ok(importedCourses.body.some(({ id }) => id === course.body.id))
    const student = await login('fixture-one', '123456').expect(200)
    const studentHeader = 'Bearer ' + student.body.token
    await api.get('/api/auth/session').set('Authorization', studentHeader).expect(200)
    const courses = await api.get('/api/my/courses').set('Authorization', studentHeader).expect(200)
    assert.ok(courses.body.some(({ id }) => id === course.body.id))
    await api
      .put('/api/auth/password')
      .set('Authorization', studentHeader)
      .send({ oldPassword: '123456', newPassword: 'abc12' })
      .expect(400, { message: '新密码至少6位' })
    await api
      .put('/api/auth/password')
      .set('Authorization', studentHeader)
      .send({ oldPassword: '123456', newPassword: 'abc123' })
      .expect(200)
    await api.get('/api/auth/session').set('Authorization', studentHeader).expect(401)
    const repeated = await importRoster([['fixture-one', '已改密学生']])
    assert.equal(repeated.body.duplicated, 1)
    assert.equal(repeated.body.temporaryCredentials, undefined)
    await login('fixture-one', '123456').expect(401)
    const changed = await login('fixture-one', 'abc123').expect(200)
    assert.equal(changed.body.user.mustChangePassword, undefined)
    const reset = await api
      .post('/api/students/' + student.body.user.id + '/reset-password')
      .set('Authorization', teacherHeader)
      .expect(200)
    assert.equal(reset.body.message, '密码已重置为 123456')
    await api
      .get('/api/auth/session')
      .set('Authorization', 'Bearer ' + changed.body.token)
      .expect(401)
    const afterReset = await login('fixture-one', '123456').expect(200)
    await api
      .get('/api/my/courses')
      .set('Authorization', 'Bearer ' + afterReset.body.token)
      .expect(200)
    await api
      .put('/api/auth/password')
      .set('Authorization', teacherHeader)
      .send({ oldPassword: password, newPassword: 'Changed-teacher-32!' })
      .expect(200)
    const run = (file) =>
      spawnSync(process.execPath, ['scripts/' + file], {
        cwd: serverRoot,
        env,
        encoding: 'utf8',
      })
    const again = run('initialize-teacher.mjs')
    assert.equal(again.status, 0, again.stderr)
    const current = await login('teacher', 'Changed-teacher-32!').expect(200)
    const restored = run('reset-teacher.mjs')
    assert.equal(restored.status, 0, restored.stderr)
    await api
      .get('/api/auth/session')
      .set('Authorization', 'Bearer ' + current.body.token)
      .expect(401)
    await login('teacher', '123456').expect(200)
    assert.ok(db.prepare('SELECT id FROM courses WHERE id=?').get(course.body.id))
  } finally {
    db?.close()
    fs.rmSync(root, { recursive: true, force: true })
  }
})
