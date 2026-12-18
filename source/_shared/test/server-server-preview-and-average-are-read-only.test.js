import {
  app,
  assert,
  call,
  course,
  db,
  request,
  student,
  teacher,
  test,
} from './_support/server-rule-api.js'

test('成绩试算与平均分配由服务端执行，不写入配置、权重或成绩，并检查角色和课程权限', async () => {
  const a = (
    await call(teacher, 'post', '/courses/' + course.id + '/assignments').send({
      assignment_summary: '作业任务说明',
      title: '平时作业',
      type: 'document',
      status: 'published',
      total_score: 100,
    })
  ).body
  const b = (
    await call(teacher, 'post', '/courses/' + course.id + '/assignments').send({
      assignment_summary: '作业任务说明',
      title: '期末作业',
      type: 'document',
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
    daily_provisional: false,
  })
  assert.equal(preview.body.weights_match, true)
  const noFinal = await call(teacher, 'post', '/courses/' + course.id + '/grade-preview')
    .send({ ...body, final_assignment_id: null })
    .expect(200)
  assert.equal(noFinal.body.students.find((s) => s.id === uid).scores.total_score, null)
  const mismatch = await call(teacher, 'post', '/courses/' + course.id + '/grade-preview')
    .send({ ...body, daily_ratio: 50 })
    .expect(200)
  assert.equal(mismatch.body.weights_match, false)
  assert.deepEqual(mismatch.body.students.find((s) => s.id === uid).scores, {
    daily_score: null,
    final_score: 80,
    total_score: null,
    daily_provisional: false,
  })
  const changeFinal = await call(teacher, 'post', '/courses/' + course.id + '/grade-preview')
    .send({ ...body, final_assignment_id: a.id })
    .expect(200)
  assert.equal(changeFinal.body.weights_match, false)
  assert.deepEqual(changeFinal.body.students.find((s) => s.id === uid).scores, {
    daily_score: null,
    final_score: 100,
    total_score: null,
    daily_provisional: false,
  })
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
