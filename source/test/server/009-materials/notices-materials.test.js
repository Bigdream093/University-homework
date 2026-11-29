import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import request from 'supertest'
import { loginForTest } from '../helpers/auth.js'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mohen-content-'))
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'test-secret'
process.env.DATA_DIR = dataDir
process.env.UPLOAD_DIR = path.join(dataDir, 'uploads')
fs.mkdirSync(process.env.UPLOAD_DIR, { recursive: true })

const { app } = await import('../../../server/src/server.js')
const { db } = await import('../../../server/src/database/db.js')
const { processCleanupBatch } = await import('../../../server/src/shared/files/storage/service.js')
const { resolveUploadPath } = await import('../../../server/src/shared/files/storage/paths.js')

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
    .prepare(
      `INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?, 'teacher')`,
    )
    .run(username, bcrypt.hashSync('123456', 10), username)
  return info.lastInsertRowid
}

test('notices: teacher creates, edits and withdraws; student visibility and ownership enforced', async () => {
  const teacherToken = await login('teacher')
  const courseId = await makeCourse(teacherToken)
  await requestAs(
    teacherToken,
    'post',
    `/api/courses/${courseId}/students`,
  ).send({
    username: '20260001',
    name: '演示学生',
  })
  const studentToken = await login('20260001')

  const noTitle = await requestAs(
    teacherToken,
    'post',
    `/api/courses/${courseId}/notices`,
  ).send({
    title: '',
    content: 'x',
  })
  assert.equal(noTitle.status, 400, '标题必填')

  const draft = await requestAs(
    teacherToken,
    'post',
    `/api/courses/${courseId}/notices`,
  ).send({
    title: '草稿通知',
    content: '还没发布',
    status: 'draft',
  })
  assert.equal(draft.status, 201)
  assert.equal(draft.body.status, 'draft')

  const published = await requestAs(
    teacherToken,
    'post',
    `/api/courses/${courseId}/notices`,
  ).send({
    title: '重要通知',
    content: '请查收',
    status: 'published',
    pinned: true,
  })
  assert.equal(published.status, 201)

  const teacherList = await requestAs(
    teacherToken,
    'get',
    `/api/courses/${courseId}/notices`,
  )
  assert.equal(teacherList.status, 200)
  assert.equal(teacherList.body.length, 2, '教师可见全部通知')

  const studentList = await requestAs(
    studentToken,
    'get',
    `/api/courses/${courseId}/notices`,
  )
  assert.equal(studentList.status, 200)
  assert.equal(studentList.body.length, 1, '学生只看到已发布')
  assert.equal(studentList.body[0].title, '重要通知')

  const otherCourse = await makeCourse(teacherToken, '未加入课程')
  const outsiderList = await requestAs(
    studentToken,
    'get',
    `/api/courses/${otherCourse}/notices`,
  )
  assert.equal(outsiderList.status, 403, '未加入课程的学生不能查看')

  const edit = await requestAs(
    teacherToken,
    'put',
    `/api/notices/${draft.body.id}`,
  ).send({
    title: '草稿通知-改',
    content: '已改',
    status: 'published',
  })
  assert.equal(edit.status, 200)
  assert.equal(edit.body.status, 'published')

  const withdrawn = await requestAs(
    teacherToken,
    'post',
    `/api/notices/${published.body.id}/withdraw`,
  )
  assert.equal(withdrawn.status, 200)

  addTeacher('otherteacher')
  const otherToken = await login('otherteacher')
  const otherTeaches = await requestAs(otherToken, 'post', '/api/courses').send(
    {
      name: '别的老师课程',
      code: 'OTH',
    },
  )
  const otherCourseId = otherTeaches.body.id
  const notOwnerList = await requestAs(
    otherToken,
    'get',
    `/api/courses/${courseId}/notices`,
  )
  assert.equal(notOwnerList.status, 403, '非本课程教师不能查看')
  const notOwnerDelete = await requestAs(
    otherToken,
    'delete',
    `/api/notices/${draft.body.id}`,
  )
  assert.equal(notOwnerDelete.status, 403, '非本课程教师不能删除他人通知')
  assert.equal(otherCourseId > 0, true)
})

test('materials: teacher uploads, student lists and downloads, delete removes file', async () => {
  const teacherToken = await login('teacher')
  const courseId = await makeCourse(teacherToken)
  await requestAs(
    teacherToken,
    'post',
    `/api/courses/${courseId}/students`,
  ).send({
    username: '20260001',
    name: '演示学生',
  })
  const studentToken = await login('20260001')

  const noTitle = await requestAs(
    teacherToken,
    'post',
    `/api/courses/${courseId}/materials`,
  )
    .field('title', '')
    .attach('file', Buffer.from('内容'), {
      filename: 'x.pdf',
      contentType: 'application/pdf',
    })
  assert.equal(noTitle.status, 400, '标题必填')

  const upload = await requestAs(
    teacherToken,
    'post',
    `/api/courses/${courseId}/materials`,
  )
    .field('title', '课程讲义')
    .field('description', '第一章')
    .attach('file', Buffer.from('讲义内容'), {
      filename: '讲义.pdf',
      contentType: 'application/pdf',
    })
  assert.equal(upload.status, 201)
  const materialId = upload.body.id
  assert.equal(upload.body.file_name, '讲义.pdf')
  const stored = db
    .prepare('SELECT file_url FROM materials WHERE id=?')
    .get(materialId)
  const physicalFile = resolveUploadPath(stored.file_url)
  assert.ok(physicalFile && path.isAbsolute(physicalFile))
  assert.equal(fs.readFileSync(physicalFile, 'utf8'), '讲义内容')

  const studentList = await requestAs(
    studentToken,
    'get',
    `/api/courses/${courseId}/materials`,
  )
  assert.equal(studentList.status, 200)
  assert.equal(studentList.body.length, 1)
  assert.equal(studentList.body[0].file_name, '讲义.pdf')
  assert.equal(studentList.body[0].file_url, undefined, '列表不泄露内部路径')

  const download = await getBinary(
    `/api/materials/${materialId}/file`,
    studentToken,
  )
  assert.equal(download.status, 200)
  assert.equal(download.body.toString(), '讲义内容')

  const ticket = await requestAs(
    studentToken,
    'post',
    '/api/downloads/ticket',
  ).send({
    kind: 'material',
    id: materialId,
  })
  assert.equal(ticket.status, 200)
  const resumedDownload = await request(app)
    .get(ticket.body.url)
    .set('Range', 'bytes=0-2')
  assert.equal(resumedDownload.status, 206)
  assert.match(resumedDownload.headers['content-range'], /^bytes 0-2\//)
  const browserDownload = await request(app)
    .get(ticket.body.url)
    .buffer(true)
    .parse((res, cb) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => cb(null, Buffer.concat(chunks)))
    })
  assert.equal(browserDownload.status, 200)
  assert.equal(browserDownload.body.toString(), '讲义内容')

  const invalidTicket = await request(app).get(
    '/api/download-files/not-a-ticket',
  )
  assert.equal(invalidTicket.status, 401)

  const outsider = await requestAs(
    teacherToken,
    'get',
    `/api/courses/${courseId}/materials`,
  )
  assert.equal(outsider.status, 200)

  const del = await requestAs(
    teacherToken,
    'delete',
    `/api/materials/${materialId}`,
  )
  assert.equal(del.status, 200)
  processCleanupBatch()
  assert.equal(
    db.prepare('SELECT id FROM materials WHERE id=?').get(materialId),
    undefined,
  )
  assert.equal(fs.existsSync(physicalFile), false, '删除资料后物理文件必须清理')

  const gone = await getBinary(
    `/api/materials/${materialId}/file`,
    studentToken,
  )
  assert.equal(gone.status, 404, '删除后文件不可再下载')
})

test('materials: non-enrolled student cannot list or download', async () => {
  const teacherToken = await login('teacher')
  const courseId = await makeCourse(teacherToken, '别人课程')
  const ownCourseId = await makeCourse(teacherToken, '独立准备非成员账号')
  await requestAs(teacherToken, 'post', `/api/courses/${ownCourseId}/students`)
    .send({ username: 'material-outsider', name: '资料非成员' })
    .expect(201)
  const studentToken = await login('material-outsider')
  const uploaded = await requestAs(
    teacherToken,
    'post',
    `/api/courses/${courseId}/materials`,
  )
    .field('title', '受保护资料')
    .attach('file', Buffer.from('private material'), {
      filename: 'private.txt',
    })
  assert.equal(uploaded.status, 201, uploaded.text)
  const materialId = uploaded.body.id
  const authorized = await getBinary(
    `/api/materials/${materialId}/file`,
    teacherToken,
  )
  assert.equal(authorized.status, 200)
  assert.equal(authorized.body.toString(), 'private material')
  const list = await requestAs(
    studentToken,
    'get',
    `/api/courses/${courseId}/materials`,
  )
  assert.equal(list.status, 403, '未加入课程的学生不能查看资料')
  await requestAs(
    studentToken,
    'get',
    `/api/materials/${materialId}/file`,
  ).expect(403)
  await requestAs(studentToken, 'post', '/api/downloads/ticket')
    .send({ kind: 'material', id: materialId })
    .expect(403)
})
