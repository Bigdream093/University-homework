import { app, assert, loginForTest, request, test } from '../../_shared/test/_support/api.js'

test('login failures trigger short backoff', async (t) => {
  const windowStart = Date.now() - 17 * 60 * 1000
  let now = windowStart
  const clock = t.mock.method(Date, 'now', () => now)
  const failedLogin = () =>
    request(app).post('/api/auth/login').send({ username: 'rate-probe', password: 'wrong' })
  for (const delay of [0, 1, 2, 4, 120]) {
    const failed = await failedLogin().expect(401)
    assert.equal(failed.body.accountRetryAfter, delay)
    assert.equal(failed.headers['retry-after'], delay ? String(delay) : undefined)
    if (delay) {
      const blocked = await failedLogin().expect(429)
      assert.equal(blocked.headers['retry-after'], String(delay))
      assert.equal(blocked.body.accountRetryAfter, delay)
      now += delay * 1000
    }
  }
  now = windowStart + 14 * 60 * 1000 + 59_000
  await failedLogin().expect(401).expect('Retry-After', '120')
  now += 1000
  await failedLogin().expect(429).expect('Retry-After', '119')
  now += 119_000
  const recovered = await failedLogin().expect(401)
  assert.equal(recovered.body.accountRetryAfter, 0)
  clock.mock.restore()
})

test('trusted proxy addresses keep clients isolated and successful login clears address failures', async () => {
  app.set('trust proxy', 1)
  try {
    for (let index = 0; index < 20; index += 1) {
      const failed = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '198.51.100.20')
        .send({ username: 'proxy-fail-' + index, password: 'wrong' })
      assert.equal(failed.status, 401)
      assert.equal(failed.body.addressRetryAfter, index === 19 ? 900 : 0)
    }
    await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.20')
      .send({ username: 'different-account', password: 'wrong' })
      .expect(429)
      .expect('Retry-After', '900')
    const otherClient = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.21')
      .send({ username: 'other-client', password: 'wrong' })
    assert.equal(otherClient.status, 401)
    for (let index = 0; index < 19; index += 1)
      await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '198.51.100.30')
        .send({ username: 'reset-fail-' + index, password: 'wrong' })
        .expect(401)
    await loginForTest(request, app, 'teacher', '123456', {
      'X-Forwarded-For': '198.51.100.30',
    })
    await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.30')
      .send({ username: 'after-reset-one', password: 'wrong' })
      .expect(401)
    await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.30')
      .send({ username: 'after-reset-two', password: 'wrong' })
      .expect(401)
  } finally {
    app.set('trust proxy', false)
  }
})
