import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import { createHash } from 'node:crypto'

import jwt from 'jsonwebtoken'

import request from 'supertest'

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-upload-protocol-'))

Object.assign(process.env, {
  NODE_ENV: 'test',
  TZ: 'Asia/Shanghai',
  JWT_SECRET: 'isolated-upload-protocol-test',
  DATA_DIR: directory,
  UPLOAD_DIR: path.join(directory, 'uploads'),
})

const { app } = await import('../../../_app/server/src/server.js')

const { db } = await import('../../../_app/server/src/database/db.js')

const { processCleanupBatch } = await import('../../server/shared/files/storage/service.js')

const { resolveUploadPath } = await import('../../server/shared/files/storage/paths.js')

const { saveMaterialSession } = await import('../../server/shared/business/materials/service.js')

after(() => {
  db.close()
  fs.rmSync(directory, { recursive: true, force: true })
})

let sequence = 0

function actor(role) {
  const { lastInsertRowid: id } = db
    .prepare('INSERT INTO users(username,name,password_hash,role) VALUES(?,?,?,?)')
    .run(`protocol-${++sequence}`, role, 'unused', role)
  return { id, token: jwt.sign({ id }, process.env.JWT_SECRET) }
}

async function call(user, method, url, body, status = 200) {
  const response = await request(app)
    [method]('/api' + url)
    .set('Authorization', 'Bearer ' + user.token)
    .send(body)
  assert.equal(response.status, status, method + ' ' + url + ': ' + response.text)
  return response.body
}

async function fixture() {
  const teacher = actor('teacher'),
    student = actor('student'),
    other = actor('student')
  const course = await call(teacher, 'post', '/courses', { name: '分片协议' }, 201)
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    course.id,
    student.id,
  )
  const assignment = await call(
    teacher,
    'post',
    `/courses/${course.id}/assignments`,
    {
      assignment_summary: '作业任务说明',
      title: '分片作业',
      type: 'document',
      status: 'published',
      total_score: 100,
      max_file_mb: 30,
      allow_resubmit_count: 0,
    },
    201,
  )
  return { teacher, student, other, course, assignment }
}

async function create(f, kind, size) {
  const material = kind === 'material'
  return call(
    material ? f.teacher : f.student,
    'post',
    '/upload-sessions',
    {
      kind,
      ...(material
        ? {
            mode: 'create',
            course_id: f.course.id,
            metadata: { title: '分片资料' },
          }
        : { assignment_id: f.assignment.id }),
      files: [
        {
          client_id: 'source',
          role: material ? 'file' : 'source',
          name: 'answer.zip',
          size,
        },
      ],
    },
    201,
  )
}

function chunk(
  user,
  session,
  bytes,
  range,
  hash = createHash('sha256').update(bytes).digest('hex'),
) {
  return request(app)
    .put(`/api/upload-sessions/${session.id}/files/${session.files[0].id}/chunk`)
    .set('Authorization', 'Bearer ' + user.token)
    .set('Content-Type', 'application/octet-stream')
    .set('Content-Range', range)
    .set('X-Chunk-SHA256', hash)
    .send(Buffer.from(bytes))
}

function physicalFile(session) {
  const row = db
    .prepare('SELECT temporary_path FROM upload_session_files WHERE id=?')
    .get(session.files[0].id)
  return resolveUploadPath(row.temporary_path)
}

export {
  test,
  assert,
  fs,
  request,
  app,
  db,
  processCleanupBatch,
  resolveUploadPath,
  saveMaterialSession,
  call,
  fixture,
  create,
  chunk,
  physicalFile,
}
