import { app, assert, loginForTest, request, test } from '../../../source/_shared/test/_support/api.js'

test('the native download session uses the authenticated server-side identity', async () => {
  const endpoint = '/api/auth/session'
  await request(app).get(endpoint).expect(401)
  await request(app).get(endpoint).set('Authorization', 'Bearer invalid').expect(401)

  for (const username of ['teacher', '20260001']) {
    const {
      body: { token, user },
    } = await loginForTest(request, app, username)
    const response = await request(app)
      .get(endpoint)
      .query({ role: user.role === 'teacher' ? 'student' : 'teacher' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    assert.deepEqual(response.body, { id: user.id, role: user.role })
  }
})
