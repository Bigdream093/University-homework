import {
  assert,
  getBinary,
  login,
  makeCourse,
  requestAs,
  test,
} from './notices-materials-test-fixtures.js'

test('materials: non-enrolled student cannot list or download', async () => {
  const teacherToken = await login('teacher')
  const courseId = await makeCourse(teacherToken, '别人课程')
  const ownCourseId = await makeCourse(teacherToken, '独立准备非成员账号')
  await requestAs(teacherToken, 'post', `/api/courses/${ownCourseId}/students`)
    .send({ username: 'material-outsider', name: '资料非成员' })
    .expect(201)
  const studentToken = await login('material-outsider')
  const uploaded = await requestAs(teacherToken, 'post', `/api/courses/${courseId}/materials`)
    .field('title', '受保护资料')
    .attach('file', Buffer.from('private material'), {
      filename: 'private.txt',
    })
  assert.equal(uploaded.status, 201, uploaded.text)
  const materialId = uploaded.body.id
  const authorized = await getBinary(`/api/materials/${materialId}/file`, teacherToken)
  assert.equal(authorized.status, 200)
  assert.equal(authorized.body.toString(), 'private material')
  const list = await requestAs(studentToken, 'get', `/api/courses/${courseId}/materials`)
  assert.equal(list.status, 403, '未加入课程的学生不能查看资料')
  await requestAs(studentToken, 'get', `/api/materials/${materialId}/file`).expect(403)
  await requestAs(studentToken, 'post', '/api/downloads/ticket')
    .send({ kind: 'material', id: materialId })
    .expect(403)
})
