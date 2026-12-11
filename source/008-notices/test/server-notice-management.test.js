import {
  addTeacher,
  assert,
  login,
  makeCourse,
  requestAs,
  test,
} from '../../009-materials/test/notices-materials-test-fixtures.js'

test('notices: teacher creates, edits and withdraws; student visibility and ownership enforced', async () => {
  const teacherToken = await login('teacher')
  const courseId = await makeCourse(teacherToken)
  await requestAs(teacherToken, 'post', `/api/courses/${courseId}/students`).send({
    username: '20260001',
    name: '演示学生',
  })
  const studentToken = await login('20260001')

  const noTitle = await requestAs(teacherToken, 'post', `/api/courses/${courseId}/notices`).send({
    title: '',
    content: 'x',
  })
  assert.equal(noTitle.status, 400, '标题必填')

  const draft = await requestAs(teacherToken, 'post', `/api/courses/${courseId}/notices`).send({
    title: '草稿通知',
    content: '还没发布',
    status: 'draft',
  })
  assert.equal(draft.status, 201)
  assert.equal(draft.body.status, 'draft')

  const published = await requestAs(teacherToken, 'post', `/api/courses/${courseId}/notices`).send({
    title: '重要通知',
    content: '请查收',
    status: 'published',
    pinned: true,
  })
  assert.equal(published.status, 201)

  const teacherList = await requestAs(teacherToken, 'get', `/api/courses/${courseId}/notices`)
  assert.equal(teacherList.status, 200)
  assert.equal(teacherList.body.length, 2, '教师可见全部通知')

  const studentList = await requestAs(studentToken, 'get', `/api/courses/${courseId}/notices`)
  assert.equal(studentList.status, 200)
  assert.equal(studentList.body.length, 1, '学生只看到已发布')
  assert.equal(studentList.body[0].title, '重要通知')

  const otherCourse = await makeCourse(teacherToken, '未加入课程')
  const outsiderList = await requestAs(studentToken, 'get', `/api/courses/${otherCourse}/notices`)
  assert.equal(outsiderList.status, 403, '未加入课程的学生不能查看')

  const edit = await requestAs(teacherToken, 'put', `/api/notices/${draft.body.id}`).send({
    title: '草稿通知-改',
    content: '已改',
    status: 'published',
  })
  assert.equal(edit.status, 200)
  assert.equal(edit.body.status, 'published')

  const withdrawn = await requestAs(
    teacherToken,
    'post',
    `/api/notices/${published.body.id}/withdraw`,
  )
  assert.equal(withdrawn.status, 200)

  addTeacher('otherteacher')
  const otherToken = await login('otherteacher')
  const otherTeaches = await requestAs(otherToken, 'post', '/api/courses').send({
    name: '别的老师课程',
    code: 'OTH',
  })
  const otherCourseId = otherTeaches.body.id
  const notOwnerList = await requestAs(otherToken, 'get', `/api/courses/${courseId}/notices`)
  assert.equal(notOwnerList.status, 403, '非本课程教师不能查看')
  const notOwnerDelete = await requestAs(otherToken, 'delete', `/api/notices/${draft.body.id}`)
  assert.equal(notOwnerDelete.status, 403, '非本课程教师不能删除他人通知')
  assert.equal(otherCourseId > 0, true)
})

test('通知排序：缺失或无效方向返回 400，只在相同置顶状态内移动', async () => {
  const token = await login('teacher')
  const courseId = await makeCourse(token, '通知排序')
  const listUrl = `/api/courses/${courseId}/notices`
  async function create(title, pinned) {
    const { status, body } = await requestAs(token, 'post', listUrl).send({ title, pinned })
    assert.equal(status, 201)
    return body.id
  }
  const first = await create('置顶一', true)
  const second = await create('置顶二', true)
  const ordinary = await create('普通通知', false)
  const moveUrl = `/api/notices/${first}/move`
  async function order() {
    const { status, body } = await requestAs(token, 'get', listUrl)
    assert.equal(status, 200)
    return body.map(({ id }) => id)
  }

  assert.deepEqual(await order(), [second, first, ordinary])
  const missing = await requestAs(token, 'post', moveUrl)
  const invalid = await requestAs(token, 'post', moveUrl).send({ direction: 'sideways' })
  assert.equal(missing.status, 400)
  assert.equal(invalid.status, 400)
  assert.equal(missing.body.message, '移动方向无效')
  assert.equal(invalid.body.message, missing.body.message)
  assert.deepEqual(await order(), [second, first, ordinary])

  const boundary = await requestAs(token, 'post', moveUrl).send({ direction: 'down' })
  assert.equal(boundary.status, 200)
  assert.deepEqual(boundary.body, { moved: false })
  const moved = await requestAs(token, 'post', moveUrl).send({ direction: 'up' })
  assert.equal(moved.status, 200)
  assert.deepEqual(moved.body, { moved: true })
  assert.deepEqual(await order(), [first, second, ordinary])
})
