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
})
