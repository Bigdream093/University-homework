import {
  app,
  assert,
  bcrypt,
  db,
  loginForTest,
  request,
  test,
} from '../../_shared/test/_support/api.js'

test('课程 API 校验用途、活动时间以及教师和学生的课程权限', async () => {
  db.prepare("INSERT INTO users(username,name,password_hash,role) VALUES(?,?,?,'teacher')").run(
    'other-course-teacher',
    '其他教师',
    bcrypt.hashSync('123456', 4),
  )
  const authorize = async (username) => {
    const { body } = await loginForTest(request, app, username)
    return (method, url) =>
      request(app)
        [method]('/api' + url)
        .set('Authorization', 'Bearer ' + body.token)
  }
  const teacher = await authorize('teacher')
  const outsider = await authorize('other-course-teacher')
  const student = await authorize('20260001')

  const regular = await teacher('post', '/courses')
    .send({ name: '日常教学课', semester: '2027 春季' })
    .expect(201)
  assert.equal(regular.body.course_type, 'regular')
  assert.equal(regular.body.semester, '2027 春季')

  const temporaryPayload = {
    name: '作业发布课',
    course_type: 'temporary',
    activity_start_at: '2027-03-01 08:00:00',
    activity_end_at: '2027-03-02 08:00:00',
  }
  const temporary = await teacher('post', '/courses').send(temporaryPayload).expect(201)
  assert.equal(temporary.body.course_type, 'temporary')
  assert.equal(temporary.body.activity_end_at, temporaryPayload.activity_end_at)
  await teacher('post', '/courses').send({ name: '类型错误', course_type: 'invalid' }).expect(400)
  await teacher('post', '/courses')
    .send({ ...temporaryPayload, activity_end_at: '2027-02-28 08:00:00' })
    .expect(400)

  const endpoint = '/courses/' + regular.body.id
  await teacher('get', endpoint).expect(200)
  await outsider('get', endpoint).expect(403)
  await student('get', endpoint).expect(403)
  await student('get', '/courses').expect(403)
  await teacher('post', endpoint + '/students')
    .send({ username: '20260001', name: '演示学生' })
    .expect(201)
  await student('get', endpoint).expect(200)
  const courses = await student('get', '/my/courses').expect(200)
  assert.deepEqual(
    courses.body.map(({ id }) => id),
    [regular.body.id],
  )

  for (const original of [regular.body, temporary.body]) {
    const path = '/courses/' + original.id
    const changes = { name: ' 新课程 ', code: ' C101 ', semester: '2028 秋季' }
    await outsider('put', path).send(changes).expect(403)
    await student('put', path).send(changes).expect(403)
    await teacher('put', path).send({ name: '原名', description: '保留简介' }).expect(200)
    await teacher('put', path).send(changes).expect(200)
    const { body } = await teacher('get', path).expect(200)
    assert.equal(body.name, '新课程')
    assert.equal(body.semester, changes.semester)
    assert.equal(body.code, 'C101')
    assert.equal(body.description, '保留简介')
    assert.equal(body.course_type, original.course_type)
    assert.equal(body.activity_start_at, original.activity_start_at)
    assert.equal(body.activity_end_at, original.activity_end_at)
    const renamed = await teacher('put', path).send({ name: '再改名' }).expect(200)
    assert.equal(renamed.body.code, 'C101')
    assert.equal(renamed.body.semester, changes.semester)
    const cleared = await teacher('put', path).send({ name: '再改名', code: '' }).expect(200)
    assert.equal(cleared.body.code, '')
    for (const invalid of [
      { name: ' ' },
      { name: '测'.repeat(201) },
      { name: '课', code: 'a'.repeat(101) },
      { name: [] },
    ])
      await teacher('put', path).send(invalid).expect(400)
    await teacher('post', path + '/archive').expect(200)
    await teacher('put', path).send(changes).expect(409)
    await teacher('post', path + '/restore').expect(200)
    await teacher('put', path).send(changes).expect(200)
  }
  const refreshed = await student('get', endpoint).expect(200)
  assert.equal(refreshed.body.code, 'C101')
})

test('课程用途原地切换：保留原课程、活动时间和所有关联数据，拒绝无效用途及同时关闭进行中的分组', async () => {
  const authorize = async (username) => {
    const { body } = await loginForTest(request, app, username)
    return (method, url) =>
      request(app)
        [method]('/api' + url)
        .set('Authorization', 'Bearer ' + body.token)
  }
  const teacher = await authorize('teacher')
  const student = await authorize('20260001')
  const activity = {
    activity_start_at: '2027-04-01 10:00:00',
    activity_end_at: '2027-04-10 17:00:00',
  }
  const { body: original } = await teacher('post', '/courses')
    .send({
      name: '用途切换验收',
      code: 'SWITCH',
      semester: '2027 春季',
      description: '保留课程内容',
      course_type: 'temporary',
      group_enabled: true,
      ...activity,
    })
    .expect(201)
  const id = original.id
  const endpoint = '/courses/' + id
  const studentId = db.prepare("SELECT id FROM users WHERE username='20260001'").get().id
  await teacher('post', endpoint + '/students')
    .send({ username: '20260001', name: '演示学生' })
    .expect(201)
  const assignmentId = db
    .prepare(
      "INSERT INTO assignments(course_id,title,status,work_mode,grade_weight) VALUES(?,?,'published','group',40)",
    )
    .run(id, '已批改的分组作业').lastInsertRowid
  const groupId = db
    .prepare(
      "INSERT INTO course_groups(course_id,name,leader_id,created_at) VALUES(?,?,?,datetime('now'))",
    )
    .run(id, '第一组', studentId).lastInsertRowid
  db.prepare('INSERT INTO course_group_members(course_group_id,student_id) VALUES(?,?)').run(
    groupId,
    studentId,
  )
  const assignmentGroupId = db
    .prepare(
      "INSERT INTO assignment_groups(assignment_id,name,submitter_id,created_at) VALUES(?,?,?,datetime('now'))",
    )
    .run(assignmentId, '第一组快照', studentId).lastInsertRowid
  db.prepare(
    'INSERT INTO assignment_group_members(assignment_group_id,student_id,name_snapshot,username_snapshot) VALUES(?,?,?,?)',
  ).run(assignmentGroupId, studentId, '演示学生', '20260001')
  db.prepare(
    "INSERT INTO group_submissions(assignment_group_id,status,score,comment,submitted_by) VALUES(?,'graded',?, ?, ?)",
  ).run(assignmentGroupId, 83, '原评语', studentId)
  db.prepare(
    "INSERT INTO notices(course_id,teacher_id,title,status) VALUES(?,?,?,'published')",
  ).run(id, original.teacher_id, '原通知')
  db.prepare('INSERT INTO materials(course_id,teacher_id,title) VALUES(?,?,?)').run(
    id,
    original.teacher_id,
    '原资料',
  )
  db.prepare('UPDATE courses SET daily_ratio=55,final_ratio=45 WHERE id=?').run(id)

  function entries() {
    return [
      ...['assignments', 'course_students', 'course_groups', 'notices', 'materials'].map((table) =>
        db.prepare('SELECT * FROM ' + table + ' WHERE course_id=?').all(id),
      ),
      db.prepare('SELECT * FROM course_group_members WHERE course_group_id=?').all(groupId),
      db.prepare('SELECT * FROM assignment_groups WHERE assignment_id=?').all(assignmentId),
      db
        .prepare('SELECT * FROM assignment_group_members WHERE assignment_group_id=?')
        .all(assignmentGroupId),
      db
        .prepare('SELECT * FROM group_submissions WHERE assignment_group_id=?')
        .all(assignmentGroupId),
    ]
  }
  const matching = (response) => response.body.find((course) => course.id === id)
  const before = entries()
  for (const invalid of [null, '', 'unsupported', 1, ['regular']])
    await teacher('put', endpoint).send({ course_type: invalid }).expect(400)
  await student('put', endpoint).send({ course_type: 'regular' }).expect(403)
  await teacher('put', endpoint).send({ course_type: 'regular', group_enabled: false }).expect(409)
  assert.equal((await teacher('get', endpoint)).body.course_type, 'temporary')

  for (const type of ['regular', 'temporary']) {
    const { body } = await teacher('put', endpoint).send({ course_type: type }).expect(200)
    assert.equal(body.course_type, type)
    if (type === 'temporary') assert.equal(body.activity_state, 'active')
    else assert.equal(body.activity_state, undefined)
    assert.equal(body.id, id)
    assert.equal(body.status, 'active')
    assert.equal(body.group_enabled, true)
    assert.equal(body.name, original.name)
    assert.equal(body.code, original.code)
    assert.equal(body.semester, original.semester)
    assert.equal(body.description, original.description)
    assert.equal(body.created_at, original.created_at)
    assert.equal(body.daily_ratio, 55)
    assert.equal(body.final_ratio, 45)
    for (const [field, expected] of Object.entries(activity)) assert.equal(body[field], expected)
    assert.deepEqual(entries(), before)
    assert.equal(matching(await teacher('get', '/courses').expect(200)).course_type, type)
    assert.equal((await student('get', endpoint).expect(200)).body.course_type, type)
    assert.equal(matching(await student('get', '/my/courses').expect(200)).course_type, type)
    const unchanged = await teacher('put', endpoint).send({ name: original.name }).expect(200)
    assert.equal(unchanged.body.course_type, type)
  }
})
