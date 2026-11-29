import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import request from 'supertest'
import { sanitizeRichText } from '../../../server/src/shared/base/content.js'
import { loginForTest } from '../helpers/auth.js'

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mohen-editor-'))
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'isolated-editor-test'
process.env.DATA_DIR = directory
process.env.UPLOAD_DIR = path.join(directory, 'uploads')
const { app } = await import('../../../server/src/server.js')
const { db } = await import('../../../server/src/database/db.js')
const { referencedFiles } = await import('../../../server/src/shared/files/storage/service.js')
after(() => {
  db.close()
  fs.rmSync(directory, { recursive: true, force: true })
})
const png = await sharp({
  create: { width: 20, height: 15, channels: 3, background: '#15554e' },
})
  .png()
  .toBuffer()

test('Rich-text images: private uploads, withdrawn notices and course copies preserve access boundaries', async () => {
  async function login(username) {
    const result = await loginForTest(request, app, username)
    return result.body.token
  }
  const teacher = await login('teacher')
  const call = (token, method, url, body) =>
    request(app)
      [method]('/api' + url)
      .set('Authorization', `Bearer ${token}`)
      .send(body)
  const course = (
    await call(teacher, 'post', '/courses', { name: '富文本图片测试' })
  ).body.id
  for (const username of ['20269901', '20269902'])
    assert.equal(
      (
        await call(teacher, 'post', `/courses/${course}/students`, {
          username,
          name: username,
        })
      ).status,
      201,
    )
  const student = await login('20269901'),
    peer = await login('20269902')
  async function upload(token, buffer = png) {
    return request(app)
      .post(`/api/courses/${course}/editor-images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', buffer, {
        filename: '截图.png',
        contentType: 'image/png',
      })
  }
  assert.equal(
    (await upload(student, Buffer.from('<svg onload="alert(1)"></svg>')))
      .status,
    400,
  )
  assert.equal(
    (await upload(student, Buffer.alloc(10 * 1024 * 1024 + 1))).status,
    413,
  )
  const image = await upload(student)
  assert.equal(image.status, 201)
  const url = image.body.url.slice(4)
  assert.equal((await call(student, 'get', url)).status, 200)
  assert.equal((await call(teacher, 'get', url)).status, 200)
  assert.equal((await call(peer, 'get', url)).status, 404)
  assert.equal((await request(app).get('/api' + url)).status, 401)
  const noticeImage = await upload(teacher)
  const noticeText = `<img src="${noticeImage.body.url}" alt="通知截图">`
  const notice = await call(teacher, 'post', `/courses/${course}/notices`, {
    title: '图片通知',
    content: noticeText,
    content_format: 'html',
    status: 'draft',
  })
  assert.equal(notice.status, 201)
  assert.equal(
    (await call(student, 'get', noticeImage.body.url.slice(4))).status,
    404,
  )
  await call(teacher, 'put', `/notices/${notice.body.id}`, {
    status: 'published',
  })
  assert.equal(
    (await call(student, 'get', noticeImage.body.url.slice(4))).status,
    200,
  )
  await call(teacher, 'put', `/notices/${notice.body.id}`, {
    content: '<p>已更新</p>',
  })
  const history = (await call(teacher, 'get', `/notices/${notice.body.id}`))
    .body
  assert.equal(history.revisions.at(-1).content, sanitizeRichText(noticeText))
  assert.equal(history.revisions.at(-1).content_format, 'html')
  assert.equal(
    (await call(student, 'get', noticeImage.body.url.slice(4))).status,
    404,
  )
  assert.equal(
    (await call(teacher, 'get', noticeImage.body.url.slice(4))).status,
    200,
  )
  const row = db
    .prepare('SELECT * FROM editor_images WHERE id=?')
    .get(noticeImage.body.id)
  assert.ok(
    referencedFiles().has(row.file_url),
    'orphan scanner retains revision images',
  )
  const legacy = await call(teacher, 'post', `/courses/${course}/assignments`, {
    assignment_summary: '作业任务说明',
    title: '旧文本',
    description: '*原样*',
  })
  assert.equal(legacy.body.description_format, 'plain')
  const assignment = await call(
    teacher,
    'post',
    `/courses/${course}/assignments`,
    {
      assignment_summary: '作业任务说明',
      title: '图文作业',
      description: noticeText,
      description_format: 'html',
      status: 'published',
    },
  )
  assert.equal(assignment.status, 201)
  assert.equal(assignment.body.description_format, 'html')
  assert.equal(
    (await call(student, 'get', noticeImage.body.url.slice(4))).status,
    200,
  )
  const copy = await call(teacher, 'post', `/courses/${course}/copy`, {
    name: '复制图文课',
    request_id: 'rich-text-course-copy-01',
  })
  assert.equal(copy.status, 201, JSON.stringify(copy.body))
  const copied = db
    .prepare("SELECT * FROM assignments WHERE course_id=? AND title='图文作业'")
    .get(copy.body.id)
  assert.equal(copied.description_format, 'html')
  const copiedImageUrl = copied.description.match(/src="([^"]+)"/)?.[1]
  assert.ok(copiedImageUrl, 'copied assignment keeps its rich-text image')
  await call(teacher, 'post', `/courses/${copy.body.id}/students`, {
    username: '20269902',
    name: '同学',
  })
  db.prepare("UPDATE assignments SET status='published' WHERE id=?").run(
    copied.id,
  )
  db.prepare(
    'DELETE FROM course_students WHERE course_id=? AND student_id=(SELECT id FROM users WHERE username=?)',
  ).run(course, '20269902')
  assert.equal(
    (await call(peer, 'get', copiedImageUrl.slice(4))).status,
    200,
    'copied course image remains accessible',
  )
  assert.equal(
    (await call(peer, 'get', noticeImage.body.url.slice(4))).status,
    404,
    'source image stays private to the source course',
  )
  db.prepare('DELETE FROM course_students WHERE course_id=?').run(copy.body.id)
  assert.equal((await call(peer, 'get', copiedImageUrl.slice(4))).status, 404)
  db.prepare("UPDATE courses SET status='archived' WHERE id=?").run(course)
  assert.equal((await upload(student)).status, 409)
})
