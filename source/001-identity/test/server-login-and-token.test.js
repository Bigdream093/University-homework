import jwt from 'jsonwebtoken'
import { app, assert, db, loginForTest, request, test } from '../../_shared/test/_support/api.js'

const username = '20260001'
const courses = (token) =>
  request(app).get('/api/my/courses').set('Authorization', `Bearer ${token}`)

test('[core-01] 登录与角色授权：学生凭证有效期为 24 小时', async (t) => {
  const {
    body: { token, user },
  } = await loginForTest(request, app, username)
  assert.equal(user.role, 'student')
  assert.equal(user.username, username)
  await request(app).get('/api/my/courses').expect(401)
  await courses('invalid').expect(401)
  await courses(token).expect(200)
  await request(app)
    .get('/api/courses')
    .set('Authorization', 'Bearer ' + token)
    .expect(403)

  const { exp, iat } = jwt.decode(token)
  assert.equal(exp - iat, 24 * 60 * 60)
  t.mock.method(Date, 'now', () => exp * 1000)
  await courses(token).expect(401)
})

test('账号：停用后拒绝登录和已签发的凭证', async () => {
  const {
    body: { token },
  } = await loginForTest(request, app, username)
  const setStatus = db.prepare('UPDATE users SET status=? WHERE username=?')
  setStatus.run('disabled', username)
  try {
    await request(app).post('/api/auth/login').send({ username, password: '123456' }).expect(401)
    await courses(token).expect(401)
  } finally {
    setStatus.run('active', username)
  }
})
