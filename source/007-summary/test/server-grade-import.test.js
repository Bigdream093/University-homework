import {
  app,
  assert,
  bcrypt,
  db,
  ExcelJS,
  loginForTest,
  request,
  test,
} from '../../_shared/test/_support/api.js'

test('成绩导入：真实模板、原始分、预检、冲突和鉴权', async () => {
  const teacher = (await loginForTest(request, app, 'teacher')).body.token
  const auth = (token = teacher) => 'Bearer ' + token
  const addCourse = (name) =>
    request(app)
      .post('/api/courses')
      .set('Authorization', auth())
      .send({ name, group_enabled: true })
      .expect(201)
  const { body: course } = await addCourse('成绩表验收课程')
  const { body: other } = await addCourse('另一门课程')
  const prefix = '/api/courses/' + course.id + '/summary'
  const roster = [
    ['000021', '甲一'],
    ['000022', '乙二'],
    ['000023', '丙三'],
  ]
  for (const [username, name] of roster)
    await request(app)
      .post('/api/courses/' + course.id + '/students')
      .set('Authorization', auth())
      .send({ username, name })
      .expect(201)
  const ids = roster.map(
    ([username]) => db.prepare('SELECT id FROM users WHERE username=?').get(username).id,
  )
  const makeAssignment = (title, extra = {}) =>
    request(app)
      .post('/api/courses/' + course.id + '/assignments')
      .set('Authorization', auth())
      .send({
        title,
        assignment_summary: '用于验收',
        type: 'document',
        total_score: 50,
        status: 'published',
        ...extra,
      })
      .expect(201)
  const { body: individual } = await makeAssignment('个人图纸')
  const { body: group } = await makeAssignment('小组图纸')
  db.prepare("UPDATE assignments SET work_mode='group' WHERE id=?").run(group.id)
  db.prepare('UPDATE assignments SET sort_order=? WHERE id=?').run(1, individual.id)
  db.prepare('UPDATE assignments SET sort_order=? WHERE id=?').run(2, group.id)
  const groupId = db
    .prepare(
      "INSERT INTO assignment_groups(assignment_id,name,created_at) VALUES(?,'样例组',datetime('now'))",
    )
    .run(group.id).lastInsertRowid
  for (const [index, [username, name]] of roster.slice(0, 2).entries())
    db.prepare(
      'INSERT INTO assignment_group_members(assignment_group_id,assignment_id,student_id,username_snapshot,name_snapshot) VALUES(?,?,?,?,?)',
    ).run(groupId, group.id, ids[index], username, name)
  const groupSubmission = db
    .prepare(
      "INSERT INTO group_submissions(assignment_group_id,status,submit_count) VALUES(?,'submitted',1)",
    )
    .run(groupId).lastInsertRowid
  const a = db
    .prepare(
      "INSERT INTO submissions(assignment_id,student_id,status,submit_count,score,comment) VALUES(?,?,'graded',1,35,'保留此评语')",
    )
    .run(individual.id, ids[0]).lastInsertRowid
  const b = db
    .prepare(
      "INSERT INTO submissions(assignment_id,student_id,status,submit_count,score) VALUES(?,?,'graded',1,28)",
    )
    .run(individual.id, ids[1]).lastInsertRowid
  const individualRow = (id) =>
    db.prepare('SELECT score,comment,grade_version,status FROM submissions WHERE id=?').get(id)
  const groupRow = () =>
    db
      .prepare('SELECT score,grade_version,status FROM group_submissions WHERE id=?')
      .get(groupSubmission)
  const template = await request(app)
    .get(prefix + '/import-template')
    .set('Authorization', auth())
    .buffer(true)
    .parse((res, callback) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => callback(null, Buffer.concat(chunks)))
      res.on('error', callback)
    })
    .expect(200)
  assert.match(template.headers['content-disposition'], /\.xlsx$/)
  const file = async (edit) => {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(template.body)
    const sheet = workbook.getWorksheet('成绩导入')
    assert.equal(sheet.getCell('A3').value, '000021')
    assert.equal(sheet.getCell('C2').value, individual.id)
    assert.equal(sheet.getCell('D2').value, group.id)
    assert.equal(sheet.getRow(2).hidden, true)
    edit?.(sheet)
    return Buffer.from(await workbook.xlsx.writeBuffer())
  }
  const upload = (route, workbook, token = teacher) =>
    request(app)
      .post(route)
      .set('Authorization', auth(token))
      .attach('file', workbook, 'fixture.xlsx')
  const preview = (workbook) => upload(prefix + '/import-preview', workbook)
  const confirm = (workbook, previewToken) =>
    upload(prefix + '/import', workbook).field('previewToken', previewToken)
  const blank = await file()
  const emptyPreview = await preview(blank).expect(200)
  assert.deepEqual(emptyPreview.body, { changes: [], errors: [], previewToken: null })
  await upload('/api/courses/' + other.id + '/summary/import-preview', blank).expect(400)
  const invalid = await file((sheet) => {
    sheet.getCell('C3').value = -1
    sheet.getCell('D3').value = 11
    sheet.getCell('D4').value = 12
    sheet.getCell('C5').value = 20
  })
  const rejected = await preview(invalid).expect(200)
  assert.equal(rejected.body.previewToken, null)
  assert.deepEqual(
    rejected.body.errors.map(({ row }) => row),
    [3, 4, 5],
  )
  assert.match(rejected.body.errors[1].reason, /同一小组分数冲突/)
  assert.match(rejected.body.errors[2].reason, /没有可评分的提交/)
  assert.equal(groupRow().score, null)

  const edited = await file((sheet) => {
    sheet.getCell('C3').value = 0
    sheet.getCell('D3').value = 42
    sheet.getCell('D4').value = 42
  })
  const check = await preview(edited).expect(200)
  assert.deepEqual(check.body.changes, [
    { row: 3, username: '000021', assignment: '个人图纸', previousScore: 35, score: 0 },
    { row: 3, username: '000021', assignment: '小组图纸', previousScore: null, score: 42 },
  ])
  assert.equal(individualRow(a).score, 35)
  assert.equal(groupRow().status, 'submitted')
  assert.ok(check.body.previewToken)
  await confirm(blank, check.body.previewToken).expect(409)
  await confirm(edited, 'invalid').expect(409)
  db.prepare('UPDATE group_submissions SET grade_version=grade_version+1 WHERE id=?').run(
    groupSubmission,
  )
  await confirm(edited, check.body.previewToken).expect(409)
  assert.equal(individualRow(a).score, 35)
  assert.equal(groupRow().score, null)

  const refresh = await preview(edited).expect(200)
  const before = groupRow().grade_version
  const apply = await confirm(edited, refresh.body.previewToken).expect(200)
  assert.equal(apply.body.updated, 2)
  assert.equal(individualRow(a).score, 0)
  assert.equal(individualRow(a).comment, '保留此评语')
  assert.equal(individualRow(b).score, 28)
  assert.equal(groupRow().score, 42)
  assert.equal(groupRow().grade_version, before + 1)
  await confirm(edited, refresh.body.previewToken).expect(409)
  const summary = await request(app).get(prefix).set('Authorization', auth()).expect(200)
  assert.deepEqual(
    summary.body.students.slice(0, 2).map((s) => s.cells[group.id].score),
    [42, 42],
  )
  assert.equal(summary.body.students[0].cells[individual.id].score, 0)

  const student = (await loginForTest(request, app, '000021')).body.token
  await upload(prefix + '/import-preview', edited, student).expect(403)
  db.prepare("INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?,'teacher')").run(
    'other-grade-teacher',
    bcrypt.hashSync('123456', 4),
    '另一教师',
  )
  const otherTeacher = (await loginForTest(request, app, 'other-grade-teacher')).body.token
  await upload(prefix + '/import-preview', edited, otherTeacher).expect(403)
  db.prepare("UPDATE courses SET status='archived' WHERE id=?").run(course.id)
  await preview(edited).expect(409)
  await request(app)
    .get(prefix + '/import-template')
    .set('Authorization', auth())
    .expect(409)
})
