import {
  ExcelJS,
  after,
  app,
  assert,
  loginForTest,
  near,
  request,
  test,
} from '../../_shared/test/_support/api.js'

test('[core-08] grade summary: config validation, weighted scores, regrade and export in roster order', async () => {
  const teacherLogin = await loginForTest(request, app, 'teacher')
  const teacherToken = teacherLogin.body.token
  const auth = (t) => ({ Authorization: `Bearer ${t}` })

  const course = await request(app)
    .post('/api/courses')
    .set(auth(teacherToken))
    .send({
      name: `汇总课程-${Date.now()}`,
      code: 'SUM',
      description: '成绩汇总测试',
    })
  assert.equal(course.status, 201)
  const courseId = course.body.id

  // 依次加入两名学生，名单原序 = 加入顺序。
  await request(app)
    .post(`/api/courses/${courseId}/students`)
    .set(auth(teacherToken))
    .send({ username: '20260101', name: '甲一' })
  await request(app)
    .post(`/api/courses/${courseId}/students`)
    .set(auth(teacherToken))
    .send({ username: '20260102', name: '乙二' })

  const mkAssignment = (title, extra = {}) =>
    request(app)
      .post(`/api/courses/${courseId}/assignments`)
      .set(auth(teacherToken))
      .send({
        assignment_summary: '作业任务说明',
        title,
        type: 'document',
        total_score: 100,
        allow_resubmit_count: 1,
        status: 'published',
        ...extra,
      })
  const a1 = await mkAssignment('作业一', { total_score: 50 })
  const a2 = await mkAssignment('作业二')
  const a3 = await mkAssignment('期末测验', { total_score: 200 })
  const draftAssignment = await mkAssignment('草稿作业', { status: 'draft' })

  // 配置校验：单项占比不能超过 100。
  const badWeight = await request(app)
    .put(`/api/courses/${courseId}/grade-config`)
    .set(auth(teacherToken))
    .send({
      daily_ratio: 40,
      final_ratio: 60,
      grade_absent_mode: 'zero',
      final_assignment_id: a3.body.id,
      weights: [{ assignment_id: a1.body.id, grade_weight: 150 }],
    })
  assert.equal(badWeight.status, 400)

  // 配置校验：平时各项占比之和必须等于平时占比。
  const badRatio = await request(app)
    .put(`/api/courses/${courseId}/grade-config`)
    .set(auth(teacherToken))
    .send({
      daily_ratio: 40,
      final_ratio: 60,
      grade_absent_mode: 'zero',
      final_assignment_id: a3.body.id,
      weights: [
        { assignment_id: a1.body.id, grade_weight: 60 },
        { assignment_id: a2.body.id, grade_weight: 60 },
      ],
    })
  assert.equal(badRatio.status, 400)

  // 草稿作业不能设为期末。
  const draftFinal = await request(app)
    .put(`/api/courses/${courseId}/grade-config`)
    .set(auth(teacherToken))
    .send({
      daily_ratio: 40,
      final_ratio: 60,
      grade_absent_mode: 'zero',
      final_assignment_id: draftAssignment.body.id,
      weights: [],
    })
  assert.equal(draftFinal.status, 400)

  // 保存配置：平时占比 40 / 期末 60；作业一占总成绩 20%、作业二 20%（合计 40 = 平时占比）。
  const saved = await request(app)
    .put(`/api/courses/${courseId}/grade-config`)
    .set(auth(teacherToken))
    .send({
      daily_ratio: 40,
      final_ratio: 60,
      grade_absent_mode: 'zero',
      final_assignment_id: a3.body.id,
      weights: [
        { assignment_id: a1.body.id, grade_weight: 20 },
        { assignment_id: a2.body.id, grade_weight: 20 },
      ],
    })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.config.daily_ratio, 40)
  assert.equal(saved.body.config.final_ratio, 60)
  await request(app).delete(`/api/assignments/${a3.body.id}`).set(auth(teacherToken)).expect(409)
  await request(app)
    .put(`/api/assignments/${a3.body.id}`)
    .set(auth(teacherToken))
    .send({ counts_toward_grade: false })
    .expect(409)

  // 提交与批改：甲一 a1=40/50 已评分、a2 只交未评；乙二 a1=30/50；甲一期末 a3=180/200。
  const s1Login = await loginForTest(request, app, '20260101')
  const s2Login = await loginForTest(request, app, '20260102')
  const s1Token = s1Login.body.token,
    s2Token = s2Login.body.token

  const submitAs = (token, assignmentId, content) =>
    request(app)
      .post(`/api/assignments/${assignmentId}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .field('content', content)
      .attach('file', Buffer.from(content), 'source.txt')
  await submitAs(s1Token, a1.body.id, '甲一作业一')
  await submitAs(s1Token, a2.body.id, '甲一作业二')
  await submitAs(s2Token, a1.body.id, '乙二作业一')
  await submitAs(s1Token, a3.body.id, '甲一期末')

  const gradeAs = async (assignmentId, username, score) => {
    const list = await request(app)
      .get(`/api/assignments/${assignmentId}/submissions`)
      .set(auth(teacherToken))
    const record = list.body.rows.find((row) => row.username === username)
    assert.ok(record?.id)
    const grade = await request(app)
      .post(`/api/assignments/${assignmentId}/grade`)
      .set(auth(teacherToken))
      .send({ score, id: record.id, kind: 'individual' })
    assert.equal(grade.status, 200)
    assert.equal(grade.body.success, true)
    return record.id
  }
  await gradeAs(a1.body.id, '20260101', 40)
  await gradeAs(a1.body.id, '20260102', 30)
  const finalSubmissionId = await gradeAs(a3.body.id, '20260101', 180)

  // 学生无权访问汇总。
  const studentView = await request(app)
    .get(`/api/courses/${courseId}/summary`)
    .set('Authorization', `Bearer ${s1Token}`)
  assert.equal(studentView.status, 403)

  const summary = await request(app).get(`/api/courses/${courseId}/summary`).set(auth(teacherToken))
  assert.equal(summary.status, 200)
  const { students } = summary.body

  // 行序严格等于名单原序。
  assert.deepEqual(
    students.map((s) => s.username),
    ['20260101', '20260102'],
  )

  // 甲一的第二项平时作业待批改，平时暂算为 80。
  near(students[0].scores.daily_score, 80)
  assert.equal(students[0].scores.daily_provisional, true)
  near(students[0].cells[a1.body.id].score, 40)
  near(students[0].cells[a3.body.id].score, 180)
  near(students[0].scores.final_score, 90)
  assert.equal(students[0].scores.total_score, null)
  assert.equal(students[0].cells[a2.body.id].status, 'submitted')

  // 乙二的未交作业没有确认记零，平时暂算为 60。
  near(students[1].scores.daily_score, 60)
  assert.equal(students[1].scores.final_score, null)
  assert.equal(students[1].scores.total_score, null)

  const compact = await request(app)
    .get(`/api/courses/${courseId}/summary`)
    .query({ view: 'course-grades' })
    .set(auth(teacherToken))
  assert.equal(compact.status, 200)
  assert.deepEqual(compact.body, {
    ...summary.body,
    students: students.map((student) => ({ ...student, cells: {} })),
  })

  // 不同满分先折算百分制；补齐平时作业后，80/90 按 40/60 加权为 86。
  await gradeAs(a2.body.id, '20260101', 80)
  const weighted = await request(app)
    .get(`/api/courses/${courseId}/summary`)
    .set(auth(teacherToken))
  near(weighted.body.students[0].scores.daily_score, 80)
  near(weighted.body.students[0].scores.final_score, 90)
  near(weighted.body.students[0].scores.total_score, 86)

  // 甲一的第一项平时作业改为 45/50，平时 85、期末 90，总成绩 88。
  const cell = students[0].cells[a1.body.id]
  const regrade = await request(app)
    .post(`/api/assignments/${a1.body.id}/grade`)
    .set(auth(teacherToken))
    .send({
      score: 45,
      id: Number(cell.api_base.split('/').at(-1)),
      kind: 'individual',
      expected_status: cell.status,
      expected_grade_version: cell.grade_version,
      expected_submit_count: cell.submit_count,
    })
  assert.equal(regrade.status, 200)
  assert.equal(regrade.body.success, true)
  const after = await request(app).get(`/api/courses/${courseId}/summary`).set(auth(teacherToken))
  near(after.body.students[0].cells[a1.body.id].score, 45)
  near(after.body.students[0].scores.daily_score, 85)
  near(after.body.students[0].scores.total_score, 88)

  // 导出：行序不变、五列成绩表。
  const added = await request(app)
    .post(`/api/courses/${courseId}/students`)
    .set(auth(teacherToken))
    .send({ username: '20260103', name: '丙三' })
  assert.equal(added.status, 201)

  async function exportSheet(
    download = request(app).get(`/api/courses/${courseId}/summary/export`).set(auth(teacherToken)),
    title = '成绩汇总',
  ) {
    const exported = await download.buffer(true).parse((res, callback) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => callback(null, Buffer.concat(chunks)))
      res.on('error', callback)
    })
    assert.equal(exported.status, 200)
    assert.match(exported.headers['content-type'], /spreadsheetml/)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(exported.body)
    assert.deepEqual(
      workbook.worksheets.map(({ name }) => name),
      title === '成绩汇总' ? ['成绩汇总', '成绩明细'] : [title],
    )
    return workbook.getWorksheet(title)
  }

  const sheet = await exportSheet()
  const detailTicket = await request(app)
    .post('/api/downloads/ticket')
    .set(auth(teacherToken))
    .send({ kind: 'course-summary', id: courseId, detail: true })
    .expect(200)
  const detail = await exportSheet(request(app).get(detailTicket.body.url), '成绩明细')
  assert.deepEqual(
    sheet.workbook.getWorksheet('成绩明细').getSheetValues(),
    detail.getSheetValues(),
  )
  assert.deepEqual(detail.getRow(1).values.slice(1), [
    '姓名',
    '学号',
    a2.body.title + '（20%）',
    a1.body.title + '（20%）',
    '平时成绩',
    '期末成绩',
    '最终成绩',
  ])
  assert.deepEqual(detail.getRow(2).values.slice(3), [80, 90, 85, 90, 88])
  assert.match(detail.getCell('E3').note, /暂算/)
  assert.equal(detail.getCell('F1').note, '期末作业：期末测验（占比 60%，折算为百分制）')
  assert.equal(detail.getCell('F3').value, '—')
  assert.equal(detail.getCell('C2').numFmt, '0.0')
  assert.equal(sheet.getCell('C2').note, undefined)
  assert.equal(sheet.getCell('C3').value, 60)
  assert.match(sheet.getCell('C3').note, /暂算/)
  assert.equal(sheet.getCell('C3').fill.fgColor.argb, 'FFFFF2CC')
  assert.match(sheet.getCell('C3').numFmt, /暂算/)
  const ticketRequest = { kind: 'course-summary', id: courseId }
  await request(app)
    .post('/api/downloads/ticket')
    .set(auth(s1Token))
    .send(ticketRequest)
    .expect(403)
  const ticket = await request(app)
    .post('/api/downloads/ticket')
    .set(auth(teacherToken))
    .send(ticketRequest)
    .expect(200)
  const browserSheet = await exportSheet(request(app).get(ticket.body.url))
  assert.deepEqual(browserSheet.getSheetValues(), sheet.getSheetValues())
  assert.equal(sheet.columnCount, 5)
  assert.equal(sheet.rowCount, 4)
  assert.deepEqual(sheet.getRow(1).values.slice(1), [
    '姓名',
    '学号',
    '平时成绩',
    '期末成绩',
    '最终成绩',
  ])
  assert.deepEqual(sheet.getRow(2).values.slice(1), ['甲一', '20260101', 85, 90, 88])
  assert.deepEqual(sheet.getRow(3).values.slice(1), ['乙二', '20260102', 60, '—', '—'])
  for (const [row, columns] of [
    [2, [3, 4, 5]],
    [3, [3]],
  ])
    for (const column of columns) assert.equal(typeof sheet.getCell(row, column).value, 'number')

  assert.equal(sheet.getCell('C4').value, null)
  assert.equal(sheet.getCell('D4').value, '—')
  assert.equal(sheet.getCell('E4').value, '—')

  const finalOnly = await request(app)
    .put(`/api/courses/${courseId}/grade-config`)
    .set(auth(teacherToken))
    .send({
      daily_ratio: 0,
      final_ratio: 100,
      final_assignment_id: a3.body.id,
      weights: [
        { assignment_id: a1.body.id, grade_weight: 0 },
        { assignment_id: a2.body.id, grade_weight: 0 },
      ],
    })
  assert.equal(finalOnly.status, 200)
  const finalOnlySheet = await exportSheet()
  assert.equal(finalOnlySheet.getCell('C2').value, null)
  assert.equal(finalOnlySheet.getCell('D2').value, 90)
  assert.equal(finalOnlySheet.getCell('E2').value, 90)

  const finalCell = after.body.students[0].cells[a3.body.id]
  const returned = await request(app)
    .post(`/api/assignments/${a3.body.id}/batch-return`)
    .set(auth(teacherToken))
    .send({
      returned_reason: '补充期末材料',
      items: [
        {
          kind: 'individual',
          id: finalSubmissionId,
          expected_status: finalCell.status,
          expected_grade_version: finalCell.grade_version,
          expected_submit_count: finalCell.submit_count,
        },
      ],
    })
    .expect(200)
  assert.equal(returned.body.success_count, 1)
  const corrected = await request(app)
    .get(`/api/assignments/${a3.body.id}/my-submission`)
    .set(auth(s1Token))
    .expect(200)
  assert.equal(corrected.body.status, 'returned')
  assert.equal(corrected.body.returned_reason, '补充期末材料')
  const pendingFinal = await exportSheet()
  assert.equal(pendingFinal.getCell('D2').value, '—')
  assert.equal(pendingFinal.getCell('E2').value, '—')

  await request(app).delete(`/api/courses/${courseId}`).set(auth(teacherToken))
})
