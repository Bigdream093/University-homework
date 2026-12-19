import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import jwt from 'jsonwebtoken'

import request from 'supertest'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-boundaries-'))

process.env.NODE_ENV = 'test'

process.env.JWT_SECRET = 'business-boundaries-test-secret'

process.env.DATA_DIR = dir

process.env.UPLOAD_DIR = path.join(dir, 'uploads')

const { app } = await import('../../../_app/server/src/server.js')

const { db } = await import('../../../_app/server/src/database/db.js')

after(() => {
  db.close()
  fs.rmSync(dir, { recursive: true, force: true })
})

let sequence = 0

function user(role) {
  const username = `boundary-${++sequence}`
  const { lastInsertRowid: id } = db
    .prepare('INSERT INTO users(username,name,password_hash,role) VALUES(?,?,?,?)')
    .run(username, username, 'unused-test-hash', role)
  return { id, role }
}

async function call(actor, method, url, body, status = 200) {
  const response = await request(app)
    [method]('/api' + url)
    .set('Authorization', `Bearer ${jwt.sign({ id: actor.id }, process.env.JWT_SECRET)}`)
    .send(body)
  assert.equal(response.status, status, `${method} ${url}: ${response.text}`)
  return response.body
}

async function fixture() {
  const teacher = user('teacher'),
    student = user('student'),
    outsider = user('teacher')
  const course = await call(teacher, 'post', '/courses', { group_enabled: true, name: '边界测试' }, 201)
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    course.id,
    student.id,
  )
  return { teacher, student, outsider, course }
}

async function assignment(f, body = {}) {
  return call(
    f.teacher,
    'post',
    `/courses/${f.course.id}/assignments`,
    {
      assignment_summary: '作业任务说明',
      title: '边界作业',
      type: 'document',
      status: 'published',
      deadline: '2099-01-01 00:00:00',
      ...body,
    },
    201,
  )
}

async function group(f) {
  return call(
    f.teacher,
    'post',
    `/courses/${f.course.id}/groups`,
    {
      name: '测试小组',
      member_ids: [f.student.id],
      leader_id: f.student.id,
    },
    201,
  )
}

async function lockGroups(teacher, courseId, min = 1, max = 6) {
  const endpoint = '/courses/' + courseId + '/group-formation'
  await call(teacher, 'post', endpoint, { action: 'open', min_size: min, max_size: max })
  await call(teacher, 'post', endpoint, { action: 'review' })
  await call(teacher, 'post', endpoint, { action: 'lock' })
}

async function extension(f, a) {
  return call(
    f.student,
    'post',
    `/assignments/${a.id}/extensions`,
    {
      reason: '需要更多时间',
      requested_deadline: '2099-02-01 00:00:00',
    },
    201,
  )
}

function row(table, id) {
  return db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id)
}

export {
  test,
  after,
  assert,
  fs,
  os,
  path,
  jwt,
  request,
  dir,
  app,
  db,
  sequence,
  user,
  call,
  fixture,
  assignment,
  group,
  lockGroups,
  extension,
  row,
}
