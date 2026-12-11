import jwt from 'jsonwebtoken'
import { app, assert, db, loginForTest, request, test } from '../../_shared/test/_support/api.js'

const username = '20260001'
const courses = (token) =>
  request(app).get('/api/my/courses').set('Authorization', `Bearer ${token}`)

test('登录：学生初始密码有效，凭证有效期为 24 小时', async (t) => {
  const {
    body: { token, user },
  } = await loginForTest(request, app, username)
  assert.equal(user.role, 'student')
  assert.equal(user.username, username)
  await courses(token).expect(200)

  const { exp, iat } = jwt.decode(token)
  assert.equal(exp - iat, 24 * 60 * 60)
  t.mock.method(Date, 'now', () => exp * 1000)
  await courses(token).expect(401)
})

test('凭证：无效凭证返回 401', async () => {
  await courses('invalid').expect(401)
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
