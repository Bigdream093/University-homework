import { app, assert, loginForTest, request, test } from './material-limit-test-fixtures.js'

test('course materials accept exe, msi, dmg and pkg installers', async () => {
  const login = await loginForTest(request, app, 'teacher')
  const token = login.body.token,
    course = await request(app)
      .post('/api/courses')
      .set('Authorization', 'Bearer ' + token)
      .send({ name: '安装包资料测试' })
  assert.equal(course.status, 201)
  for (const extension of ['exe', 'msi', 'dmg', 'pkg']) {
    const response = await request(app)
      .post('/api/courses/' + course.body.id + '/materials')
      .set('Authorization', 'Bearer ' + token)
      .field('title', extension + '安装包')
      .attach('file', Buffer.from('installer'), {
        filename: 'setup.' + extension,
      })
    assert.equal(response.status, 201, response.text)
  }
})
