import {
  app,
  assert,
  bcrypt,
  db,
  loginForTest,
  request,
  test,
} from '../../_shared/test/_support/api.js'

test('initial teacher login can read courses; voluntary password change invalidates the old token', async () => {
  const username = 'initial-password-teacher'
  db.prepare("INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?,'teacher')").run(
    username,
    bcrypt.hashSync('123456', 4),
    '主动改密测试教师',
  )
  const firstLogin = await loginForTest(request, app, username)
  assert.deepEqual(Object.keys(firstLogin.body.user).sort(), ['id', 'name', 'role', 'username'])
  await request(app)
    .get('/api/courses')
    .set('Authorization', 'Bearer ' + firstLogin.body.token)
    .expect(200)

  const changePassword = (oldPassword, newPassword) =>
    request(app)
      .put('/api/auth/password')
      .set('Authorization', `Bearer ${firstLogin.body.token}`)
      .send({ oldPassword, newPassword })
  const account = db.prepare('SELECT password_hash, auth_version FROM users WHERE username=?')
  const before = account.get(username)
  for (const [oldPassword, newPassword] of [
    ['wrong', 'new123'],
    ['123456', 'new12'],
    ['123456', '123456'],
    ['123456', '字'.repeat(25)],
  ]) {
    await changePassword(oldPassword, newPassword).expect(400)
    assert.deepEqual(account.get(username), before)
    await loginForTest(request, app, username)
    await request(app)
      .get('/api/courses')
      .set('Authorization', `Bearer ${firstLogin.body.token}`)
      .expect(200)
  }

  const acceptedPassword = '字'.repeat(24)
  await changePassword('123456', acceptedPassword).expect(200)
  const oldToken = await request(app)
    .get('/api/courses')
    .set('Authorization', `Bearer ${firstLogin.body.token}`)
  assert.equal(oldToken.status, 401)

  const login = await request(app)
    .post('/api/auth/login')
    .send({ username, password: acceptedPassword })
  assert.equal(login.status, 200)
  assert.equal(login.body.user.role, 'teacher')
  const courses = await request(app)
    .get('/api/courses')
    .set('Authorization', `Bearer ${login.body.token}`)
  assert.equal(courses.status, 200)
  assert.ok(Array.isArray(courses.body))
})

test('登录请求拒绝缺失正文、数组和错误媒体类型', async () => {
  await request(app).post('/api/auth/login').expect(400)
  await request(app).post('/api/auth/login').send([]).expect(400)
  await request(app).post('/api/auth/login').type('text').send('plain text').expect(415)
})
