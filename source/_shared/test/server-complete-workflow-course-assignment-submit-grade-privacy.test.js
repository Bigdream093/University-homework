import { app, assert, bcrypt, db, loginForTest, request, test } from './_support/api.js'

test('[core-06] complete workflow: course, assignment, submit, grade and privacy boundary', async () => {
  const teacherLogin = await loginForTest(request, app, 'teacher')
  const studentLogin = await loginForTest(request, app, '20260001')
  const teacherToken = teacherLogin.body.token,
    studentToken = studentLogin.body.token
  const absentUsername = `2026${String(Date.now()).slice(-8)}`
  const absentStudentId = db
    .prepare(`INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?,'student')`)
    .run(absentUsername, bcrypt.hashSync('123456', 4), '未交学生').lastInsertRowid

  const course = await request(app)
    .post('/api/courses')
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({
      name: `自动测试课程-${Date.now()}`,
      code: 'TEST',
      description: '自动化完整流程',
    })
  assert.equal(course.status, 201)

  const addStudent = await request(app)
    .post(`/api/courses/${course.body.id}/students`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ username: '20260001', name: '演示学生' })
  assert.ok([200, 201].includes(addStudent.status))
  const addAbsentStudent = await request(app)
    .post(`/api/courses/${course.body.id}/students`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ username: absentUsername, name: '未交学生' })
  assert.ok([200, 201].includes(addAbsentStudent.status))

  const assignment = await request(app)
    .post(`/api/courses/${course.body.id}/assignments`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({
      assignment_summary: '作业任务说明',
      title: '在线测试作业',
      type: 'document',
      total_score: 100,
      allow_resubmit_count: 1,
      status: 'published',
    })
  assert.equal(assignment.status, 201)

  const policy = await request(app)
    .get(`/api/assignments/${assignment.body.id}/submission-policy`)
    .set('Authorization', `Bearer ${studentToken}`)
  assert.equal(policy.status, 200)
  assert.equal(typeof policy.body.is_late, 'boolean')
  assert.equal(policy.body.can_submit, true)

  const submit = await request(app)
    .post(`/api/assignments/${assignment.body.id}/submit`)
    .set('Authorization', `Bearer ${studentToken}`)
    .field('content', '这是学生的在线作答。')
    .attach('file', Buffer.from('source'), 'source.txt')
  assert.equal(submit.status, 201)
  assert.ok(submit.body.receipt_no)
  assert.equal(submit.body.submit_count, 1)
  const ownReceipt = await request(app)
    .get(`/api${submit.body.api_base}/receipts`)
    .set('Authorization', `Bearer ${studentToken}`)
    .expect(200)
  assert.deepEqual(
    ownReceipt.body.map((receipt) => receipt.receipt_no),
    [submit.body.receipt_no],
  )

  const list = await request(app)
    .get(`/api/assignments/${assignment.body.id}/submissions`)
    .set('Authorization', `Bearer ${teacherToken}`)
  assert.equal(list.status, 200)
  assert.equal(list.body.page, 1)
  assert.equal(list.body.page_size, 50)
  const record = list.body.rows.find((row) => row.username === '20260001')
  assert.ok(record?.id)

  const removedSingleGrade = await request(app)
    .post(`/api/submissions/${record.id}/grade`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ score: 92 })
  assert.equal(removedSingleGrade.status, 404)
  const removedSingleReturn = await request(app)
    .post(`/api/submissions/${record.id}/return`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ returned_reason: '旧路由不再支持' })
  assert.equal(removedSingleReturn.status, 404)

  const paged = await request(app)
    .get(`/api/assignments/${assignment.body.id}/submissions?page=1&page_size=1`)
    .set('Authorization', `Bearer ${teacherToken}`)
  assert.equal(paged.status, 200)
  assert.equal(paged.body.total, 2)
  assert.equal(paged.body.rows.length, 1)
  assert.equal(paged.body.counts.submitted, 1)

  const inbox = await request(app)
    .get('/api/teacher/pending-reviews?page=1&page_size=20')
    .set('Authorization', `Bearer ${teacherToken}`)
  assert.equal(inbox.status, 200)
  assert.equal(inbox.body.total, 1)
  assert.equal(inbox.body.rows[0].assignment_id, assignment.body.id)

  for (const score of [null, '']) {
    const emptyGrade = await request(app)
      .post(`/api/assignments/${assignment.body.id}/grade`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ score, id: record.id, kind: 'individual' })
    assert.equal(emptyGrade.status, 400)
  }
  const zeroGrade = await request(app)
    .post(`/api/assignments/${assignment.body.id}/grade`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ score: 0, id: record.id, kind: 'individual' })
  assert.equal(zeroGrade.status, 200)
  assert.equal(zeroGrade.body.success, true)

  const grade = await request(app)
    .post(`/api/assignments/${assignment.body.id}/grade`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({
      score: 92,
      comment: '完成良好',
      id: record.id,
      kind: 'individual',
      expected_status: 'graded',
      expected_grade_version: 1,
      expected_submit_count: record.submit_count,
    })
  assert.equal(grade.status, 200)
  assert.equal(grade.body.success, true)

  const markAbsent = () =>
    request(app)
      .post(`/api/assignments/${assignment.body.id}/absence-zero`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ student_id: absentStudentId, kind: 'individual' })
  assert.equal((await markAbsent()).status, 409)
  db.prepare('UPDATE assignments SET deadline=? WHERE id=?').run(
    '2000-01-01 00:00:00',
    assignment.body.id,
  )
  const absence = await markAbsent()
  assert.equal(absence.status, 200)
  assert.equal(absence.body.success, true)
  const rowsAfterBatch = await request(app)
    .get(`/api/assignments/${assignment.body.id}/submissions`)
    .set('Authorization', `Bearer ${teacherToken}`)
  const absenceRow = rowsAfterBatch.body.rows.find((row) => row.student_id === absentStudentId)
  assert.equal(absenceRow.id, null)
  assert.equal(absenceRow.absence_graded, true)
  assert.equal(absenceRow.score, 0)
  db.prepare('UPDATE assignments SET deadline=NULL WHERE id=?').run(assignment.body.id)

  const absentStudentLogin = await loginForTest(request, app, absentUsername)
  const absentSubmission = await request(app)
    .get(`/api/assignments/${assignment.body.id}/my-submission`)
    .set('Authorization', `Bearer ${absentStudentLogin.body.token}`)
  assert.equal(absentSubmission.body, null)

  const studentView = await request(app)
    .get(`/api/assignments/${assignment.body.id}/my-submission`)
    .set('Authorization', `Bearer ${studentToken}`)
  assert.equal(studentView.body.status, 'graded')
  assert.equal(Object.hasOwn(studentView.body, 'score'), false)
  assert.equal(studentView.body.comment, '完成良好')

  const exported = await request(app)
    .get(`/api/assignments/${assignment.body.id}/export`)
    .set('Authorization', `Bearer ${teacherToken}`)
  assert.equal(exported.status, 404)

  const batchReturn = await request(app)
    .post(`/api/assignments/${assignment.body.id}/batch-return`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({
      returned_reason: '请补充说明',
      items: [
        {
          id: record.id,
          kind: 'individual',
          expected_status: 'graded',
          expected_grade_version: 2,
          expected_submit_count: record.submit_count,
        },
      ],
    })
  assert.equal(batchReturn.status, 200)
  assert.equal(batchReturn.body.success_count, 1)

  const teacherAuth = { Authorization: 'Bearer ' + teacherToken }
  const studentAuth = { Authorization: 'Bearer ' + studentToken }
  const review = await request(app)
    .post(`/api/courses/${course.body.id}/assignments`)
    .set(teacherAuth)
    .send({
      title: '仅批阅作业',
      assignment_summary: '作业任务说明',
      type: 'document',
      status: 'published',
      counts_toward_grade: false,
    })
  assert.equal(review.status, 201, review.text)
  assert.equal(review.body.counts_toward_grade, 0)
  const reviewUrl = '/api/assignments/' + review.body.id
  const reviewSubmission = await request(app)
    .post(reviewUrl + '/submit')
    .set(studentAuth)
    .field('content', '仅批阅作业的答复')
    .attach('file', Buffer.from('source'), 'source.txt')
  assert.equal(reviewSubmission.status, 201, reviewSubmission.text)
  const pending = () => request(app).get('/api/teacher/pending-reviews').set(teacherAuth)
  const isPending = (result) => result.body.rows.some((row) => row.assignment_id === review.body.id)
  assert.equal(isPending(await pending()), true)
  const item = { id: reviewSubmission.body.id, kind: 'individual', expected_status: 'submitted' }
  const gradeReview = (payload) =>
    request(app)
      .post(reviewUrl + '/grade')
      .set(teacherAuth)
      .send(payload)
  assert.equal((await gradeReview({ ...item, score: 80 })).status, 409)
  assert.equal(
    (
      await request(app)
        .post(reviewUrl + '/batch-grade')
        .set(teacherAuth)
        .send({ items: [item] })
    ).status,
    404,
  )
  assert.equal((await gradeReview({ ...item, comment: '已阅，继续补充案例。' })).status, 200)
  assert.equal(isPending(await pending()), false)
  const page = await request(app)
    .get(reviewUrl + '/student-page')
    .set(studentAuth)
  assert.equal(page.body.submission.comment, '已阅，继续补充案例。')
  assert.equal(Object.hasOwn(page.body.submission, 'score'), false)
  const reviewRows = await request(app)
    .get(reviewUrl + '/submissions')
    .set(teacherAuth)
  assert.equal(reviewRows.body.rows.find((row) => row.id === item.id).score, null)
  const summary = await request(app).get(`/api/courses/${course.body.id}/summary`).set(teacherAuth)
  assert.equal(summary.status, 200)
  assert.equal(
    summary.body.assignments.some((assignment) => assignment.id === review.body.id),
    false,
  )
  assert.ok(summary.body.students.every((student) => !Object.hasOwn(student.cells, review.body.id)))
  const enableGrade = await request(app)
    .put(reviewUrl)
    .set(teacherAuth)
    .send({ counts_toward_grade: true })
  assert.equal(enableGrade.status, 200, enableGrade.text)
  assert.equal(isPending(await pending()), true)
  assert.equal((await gradeReview({ ...item, score: 85 })).status, 200)

  await request(app)
    .delete(`/api/courses/${course.body.id}`)
    .set('Authorization', `Bearer ${teacherToken}`)
})
