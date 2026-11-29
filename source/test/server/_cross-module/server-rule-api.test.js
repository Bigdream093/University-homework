import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mohen-server-rules-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  TZ: 'Asia/Shanghai',
  JWT_SECRET: 'isolated-rule-api-test-only',
  DATA_DIR: directory,
  UPLOAD_DIR: path.join(directory, 'uploads'),
})
const { app } = await import('../../../server/src/server.js')
const { db } = await import('../../../server/src/database/db.js')
after(() => {
  db.close()
  const resolved = path.resolve(directory)
  assert.equal(path.dirname(resolved), path.resolve(os.tmpdir()))
  assert(path.basename(resolved).startsWith('mohen-server-rules-'))
  fs.rmSync(resolved, { recursive: true, force: true })
})
const teacher = (
  await request(app).post('/api/auth/login').send({ username: 'teacher', password: '123456' })
).body.token
const course = (
  await request(app)
    .post('/api/courses')
    .set('Authorization', 'Bearer ' + teacher)
    .send({ name: '规则接口隔离课程' })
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

test('公开策略提供浏览器所需参数，不泄露密钥或存储路径', async () => {
  const { body } = await request(app).get('/api/client-policy').expect(200)
  assert.equal(body.chunkBytes, 8 * 1024 * 1024)
  assert.equal(body.requiredAnswerMaxChars, 5000)
  assert.deepEqual(body.previewExtensions, ['jpg', 'jpeg', 'png'])
  assert.doesNotMatch(JSON.stringify(body), /jwtSecret|isolated-rule|uploadDir|dataDir/)
})

test('成绩试算与平均分配由服务端执行，不写入配置、权重或成绩，并检查角色和课程权限', async () => {
  const a = (
    await call(teacher, 'post', '/courses/' + course.id + '/assignments').send({
      assignment_summary: '作业任务说明',
      title: '平时作业',
      type: 'online',
      status: 'published',
      total_score: 100,
    })
  ).body
  const b = (
    await call(teacher, 'post', '/courses/' + course.id + '/assignments').send({
      assignment_summary: '作业任务说明',
      title: '期末作业',
      type: 'online',
      status: 'published',
      total_score: 50,
    })
  ).body
  const uid = db.prepare("SELECT id FROM users WHERE username='rule-student'").get().id
  const insert = db.prepare(
    "INSERT INTO submissions(assignment_id,student_id,score,status,submit_count) VALUES(?,?,?,'graded',1)",
  )
  insert.run(a.id, uid, 100)
  insert.run(b.id, uid, 40)
  const before = {
    course: db.prepare('SELECT * FROM courses WHERE id=?').get(course.id),
    assignments: db.prepare('SELECT * FROM assignments WHERE course_id=?').all(course.id),
    submissions: db.prepare('SELECT * FROM submissions').all(),
  }
  const body = {
    daily_ratio: 35,
    final_assignment_id: b.id,
    weights: [
      { assignment_id: a.id, grade_weight: 35 },
      { assignment_id: b.id, grade_weight: 0 },
    ],
  }
  const preview = await call(teacher, 'post', '/courses/' + course.id + '/grade-preview')
    .send(body)
    .expect(200)
  assert.deepEqual(preview.body.students.find((s) => s.id === uid).scores, {
    daily_score: 100,
    final_score: 80,
    total_score: 87,
  })
  assert.equal(preview.body.weights_match, true)
  const distributed = await call(teacher, 'post', '/courses/' + course.id + '/grade-preview')
    .send({ ...body, distribute: true, daily_ratio: 1 })
    .expect(200)
  assert.equal(distributed.body.weights[a.id], 1)
  await call(student, 'post', '/courses/' + course.id + '/grade-preview')
    .send(body)
    .expect(403)
  await request(app)
    .post('/api/courses/' + course.id + '/grade-preview')
    .send(body)
    .expect(401)
  await call(teacher, 'post', '/courses/' + course.id + '/grade-preview')
    .send({ ...body, weights: [{ assignment_id: 999999, grade_weight: 1 }] })
    .expect(400)
  for (const invalid of [{ weights: [null] }, { weights: {} }, { final_assignment_id: 'bad' }])
    await call(teacher, 'post', '/courses/' + course.id + '/grade-preview')
      .send({ ...body, ...invalid })
      .expect(400)
  assert.deepEqual(
    {
      course: db.prepare('SELECT * FROM courses WHERE id=?').get(course.id),
      assignments: db.prepare('SELECT * FROM assignments WHERE course_id=?').all(course.id),
      submissions: db.prepare('SELECT * FROM submissions').all(),
    },
    before,
  )
})

test('结构化题目与答案在服务端转换，旧存储格式、草稿恢复、长度和题目版本校验保持兼容', async () => {
  const questions = [{ id: 'q1', title: '用时', guidance: '小时', maxChars: 3 }]
  await call(teacher, 'post', '/courses/' + course.id + '/required-questions/validate')
    .send({ questions: [{ ...questions[0], guidance: null }] })
    .expect(400)
  const a = (
    await call(teacher, 'post', '/courses/' + course.id + '/assignments').send({
      assignment_summary: '作业任务说明',
      title: '必答题作业',
      type: 'online',
      status: 'published',
      required_questions: questions,
    })
  ).body
  assert.deepEqual(a.required_questions, questions)
  const wire = JSON.stringify({ answers: { q1: '2小时' } })
  const metadata = { content: wire, answer_question: a.required_answer }
  await call(student, 'post', '/assignments/' + a.id + '/submission-check')
    .send({ metadata, files: [] })
    .expect(200)
  await call(student, 'post', '/assignments/' + a.id + '/submission-check')
    .send({
      metadata: { ...metadata, content: JSON.stringify({ answers: { q1: '超过三个字' } }) },
      files: [],
    })
    .expect(400)
  await call(student, 'post', '/assignments/' + a.id + '/submission-check')
    .send({
      metadata: { ...metadata, content: JSON.stringify({ answers: { other: '答案' } }) },
      files: [],
    })
    .expect(400)
  const submitted = (
    await call(student, 'post', '/assignments/' + a.id + '/submit')
      .send({ ...metadata, base_version: 0 })
      .expect(201)
  ).body
  const stored = db.prepare('SELECT content FROM submissions WHERE id=?').get(submitted.id).content
  assert.equal(JSON.parse(stored).kind, 'required-answers')
  const page = (await call(student, 'get', '/assignments/' + a.id + '/student-page').expect(200))
    .body
  assert.deepEqual(page.submission.answer_values, { q1: '2小时' })
  for (const content of [wire, stored])
    assert.deepEqual(
      (
        await call(student, 'post', '/assignments/' + a.id + '/answer-view')
          .send({ content })
          .expect(200)
      ).body.answer_values,
      { q1: '2小时' },
    )
  await call(student, 'post', '/assignments/' + a.id + '/submit')
    .send({ ...metadata, answer_question: '过期题目', base_version: 1 })
    .expect(409)
})
