import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import request from 'supertest'

import bcrypt from 'bcryptjs'

import ExcelJS from 'exceljs'

import { loginForTest } from '../../../_app/test/server/helpers/auth.js'

import {
  serializeRequiredQuestions,
  serializeRequiredAnswers,
} from '../../server/shared/business/submissions/requiredAnswers.js'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-unified-'))

process.env.NODE_ENV = 'test'

process.env.TZ = 'UTC'

process.env.JWT_SECRET = 'isolated-test-secret'

process.env.DATA_DIR = dir

process.env.UPLOAD_DIR = path.join(dir, 'uploads')

fs.mkdirSync(process.env.UPLOAD_DIR, { recursive: true })

const { app } = await import('../../../_app/server/src/server.js')

const { db } = await import('../../../_app/server/src/database/db.js')

const { nowText, isLate, validTime } = await import('../../server/shared/base/time.js')

const { recoverOperations } = await import('../../server/shared/files/upload/requestTracking.js')

const { quarantineOrphans, purgeExpiredQuarantine, pruneOperationalRecords, processCleanupBatch } =
  await import('../../server/shared/files/storage/service.js')

after(() => {
  db.close()
  fs.rmSync(dir, { recursive: true, force: true })
})

const tokens = {}

async function login(name) {
  if (!tokens[name]) {
    const r = await loginForTest(request, app, name)
    tokens[name] = r.body.token
  }
  return tokens[name]
}

async function call(name, method, url, body, status = 200) {
  const req = request(app)
    [method]('/api' + url)
    .set('Authorization', 'Bearer ' + (await login(name)))

  const r =
    method === 'post' && url.endsWith('/submit') && body?.content
      ? await req.field(body).attach('file', Buffer.from('source'), 'source.txt')
      : await req.send(body)
  assert.equal(r.status, status, method + ' ' + url + ': ' + r.text)
  return r.body
}

async function submissionRows(name, assignmentId) {
  const response = await call(name, 'get', `/assignments/${assignmentId}/submissions`)
  assert.ok(Array.isArray(response.rows), 'submission list returns paginated rows')
  return response.rows
}

function submissionItem(apiBase) {
  const kind = apiBase.startsWith('/group-submissions/') ? 'group' : 'individual'
  return { id: Number(apiBase.split('/').at(-1)), kind }
}

async function submissionAction(name, action, assignmentId, apiBase, body, status = 200) {
  const item = submissionItem(apiBase)
  const endpoint = action === 'grade' ? 'grade' : 'batch-return'
  const payload = action === 'grade' ? { ...body, ...item } : { ...body, items: [item] }
  return call(name, 'post', `/assignments/${assignmentId}/${endpoint}`, payload, status)
}

const { resolveUploadPath } = await import('../../server/shared/files/storage/paths.js')

const diskPath = (key) => resolveUploadPath(key)

let sequence = 0

async function fixture() {
  const c = await call(
    'teacher',
    'post',
    '/courses',
    { group_enabled: true, name: '统一测试' + ++sequence },
    201,
  )
  for (const n of ['alice', 'bob', 'cara'])
    await call(
      'teacher',
      'post',
      '/courses/' + c.id + '/students',
      { username: n, name: n + '同学' },
      201,
    )
  return {
    c,
    alice: db.prepare("SELECT id FROM users WHERE username='alice'").get().id,
    bob: db.prepare("SELECT id FROM users WHERE username='bob'").get().id,
    cara: db.prepare("SELECT id FROM users WHERE username='cara'").get().id,
  }
}

async function assignment(c, body = {}) {
  return call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '测试作业',
      type: 'document',
      status: 'published',
      allow_resubmit_count: -1,
      deadline: '2099-01-01 00:00:00',
      ...body,
    },
    201,
  )
}

async function submit(name, a, key, content = '答案', base = 0) {
  return request(app)
    .post('/api/assignments/' + a.id + '/submit')
    .set('Authorization', 'Bearer ' + (await login(name)))
    .set('Idempotency-Key', key)
    .field({ content, base_version: base })
    .attach('file', Buffer.from(content), 'answer.txt')
}

async function lockGroups(teacher, courseId, min = 1, max = 6) {
  const endpoint = '/courses/' + courseId + '/group-formation'
  await call(teacher, 'post', endpoint, { action: 'open', min_size: min, max_size: max })
  await call(teacher, 'post', endpoint, { action: 'review' })
  await call(teacher, 'post', endpoint, { action: 'lock' })
}

async function groupFixture() {
  const f = await fixture(),
    g = await call(
      'teacher',
      'post',
      '/courses/' + f.c.id + '/groups',
      { name: '甲组', member_ids: [f.alice, f.bob], leader_id: f.alice },
      201,
    )
  await call('teacher', 'delete', '/courses/' + f.c.id + '/students/' + f.cara)
  await lockGroups('teacher', f.c.id)
  const a = await assignment(f.c, { work_mode: 'group', status: 'draft' })
  await call('teacher', 'post', '/assignments/' + a.id + '/groups/snapshot', {
    group_ids: [g.id],
  })
  await call('teacher', 'post', '/assignments/' + a.id + '/publish')
  return { ...f, g, a }
}

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

const JPEG_1PX = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==',
  'base64',
)

async function submitWithPreviews(name, a, key, previewBuffers = [], base = 0) {
  const req = request(app)
    .post('/api/assignments/' + a.id + '/submit')
    .set('Authorization', 'Bearer ' + (await login(name)))
    .set('Idempotency-Key', key)
    .field('base_version', String(base))
    .attach('file', Buffer.from('source'), { filename: 'design.dwg' })
  for (const [index, buffer] of previewBuffers.entries())
    req.attach('previews', buffer, { filename: `preview-${index}.png` })
  return req
}

export {
  test,
  after,
  assert,
  fs,
  os,
  path,
  request,
  bcrypt,
  ExcelJS,
  loginForTest,
  serializeRequiredQuestions,
  serializeRequiredAnswers,
  dir,
  app,
  db,
  nowText,
  isLate,
  validTime,
  recoverOperations,
  quarantineOrphans,
  purgeExpiredQuarantine,
  pruneOperationalRecords,
  processCleanupBatch,
  tokens,
  login,
  call,
  submissionRows,
  submissionItem,
  submissionAction,
  resolveUploadPath,
  diskPath,
  sequence,
  fixture,
  assignment,
  submit,
  lockGroups,
  groupFixture,
  PNG_1PX,
  JPEG_1PX,
  submitWithPreviews,
}
