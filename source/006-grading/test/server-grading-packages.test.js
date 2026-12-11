import {
  app,
  assert,
  getBinary,
  loginForTest,
  makeAssignment,
  makeCourse,
  request,
  teacherLogin,
  test,
  zipEntryNames,
} from '../../_shared/test/_support/submission-packages.js'

test('package endpoint reports 400 when nobody has submitted', async () => {
  const teacherToken = await teacherLogin()
  const courseId = await makeCourse(teacherToken)
  const assignmentId = await makeAssignment(teacherToken, courseId, 'append')
  const zipRes = await request(app)
    .get(`/api/assignments/${assignmentId}/package`)
    .set('Authorization', `Bearer ${teacherToken}`)
  assert.equal(zipRes.status, 400)
})

test('single and assignment packages include source files and preview images', async () => {
  const teacherToken = await teacherLogin(),
    courseId = await makeCourse(teacherToken)
  await request(app)
    .post(`/api/courses/${courseId}/students`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({ username: '20260002', name: '图片学生' })
  const created = await request(app)
    .post(`/api/courses/${courseId}/assignments`)
    .set('Authorization', `Bearer ${teacherToken}`)
    .send({
      assignment_summary: '作业任务说明',
      title: '图纸作业',
      type: 'document',
      status: 'published',
      allow_resubmit_count: -1,
      require_preview_image: true,
      preview_max_count: 2,
    })
  const token = (await loginForTest(request, app, '20260002')).body.token
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  )
  const submitted = await request(app)
    .post(`/api/assignments/${created.body.id}/submit`)
    .set('Authorization', `Bearer ${token}`)
    .attach('file', Buffer.from('drawing'), { filename: '成果.dwg' })
    .attach('previews', png, {
      filename: '总平面图.png',
      contentType: 'image/png',
    })
  assert.equal(submitted.status, 201, submitted.text)
  for (const url of [
    `/api/submissions/${submitted.body.id}/package`,
    `/api/assignments/${created.body.id}/package`,
  ]) {
    const zip = await getBinary(url, teacherToken),
      names = zipEntryNames(zip.body)
    assert.equal(zip.status, 200)
    assert.ok(names.some((name) => name.includes('次_附件_')))
    assert.ok(names.some((name) => name.includes('次_图片01_')))
    assert.ok(
      names.every((name) => name.split('/').length === (url.includes('/assignments/') ? 2 : 1)),
    )
  }
})
