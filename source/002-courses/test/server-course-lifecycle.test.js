import {
  app,
  assert,
  assignment,
  call,
  db,
  extension,
  fixture,
  jwt,
  request,
  row,
  test,
} from '../../_shared/test/_support/business-boundaries.js'

test('归档关联表更新失败时回滚，重试成功后同步更新状态', async () => {
  for (const failingTable of ['extension_requests', 'courses']) {
    const f = await fixture(),
      a = await assignment(f),
      e = await extension(f, a)
    const n = await call(
      f.teacher,
      'post',
      `/courses/${f.course.id}/notices`,
      {
        title: '草稿通知',
        status: 'draft',
      },
      201,
    )
    const before = [
      row('courses', f.course.id),
      row('extension_requests', e.id),
      row('notices', n.id),
    ]
    db.exec(`CREATE TEMP TRIGGER fail_archive BEFORE UPDATE ON ${failingTable}
      BEGIN SELECT RAISE(ABORT, 'injected archive failure'); END`)
    try {
      const requestId = 'deadbeef-1234'
      const failedArchive = await request(app)
        .post(`/api/courses/${f.course.id}/archive`)
        .set('Authorization', `Bearer ${jwt.sign({ id: f.teacher.id }, process.env.JWT_SECRET)}`)
        .set('X-Client-Reference', requestId)
        .send({})
      assert.equal(failedArchive.status, 500)
      assert.equal(failedArchive.body.request_id, requestId)
      assert.deepEqual(
        [row('courses', f.course.id), row('extension_requests', e.id), row('notices', n.id)],
        before,
      )
      const { archiveCourse } = await import('../../002-courses/server/archive.js')
      assert.throws(() => archiveCourse(f.course.id, f.teacher), /injected archive failure/)
      assert.deepEqual(
        [row('courses', f.course.id), row('extension_requests', e.id), row('notices', n.id)],
        before,
      )
    } finally {
      db.exec('DROP TRIGGER fail_archive')
    }
    await call(f.teacher, 'post', `/courses/${f.course.id}/archive`)
    assert.equal(row('courses', f.course.id).status, 'archived')
    assert.equal(row('extension_requests', e.id).status, 'cancelled')
    assert.deepEqual(row('notices', n.id), before[2])
  }
})

test('删除进行中的课程清理本课记录和文件，保留其他课程数据', async () => {
  const { processCleanupBatch } =
    await import('../../_shared/server/shared/files/storage/service.js')
  const { resolveUploadPath } = await import('../../_shared/server/shared/files/storage/paths.js')
  const { existsSync } = await import('node:fs')

  async function createCourseRecords() {
    const f = await fixture()
    const work = await assignment(f)
    const { body: submission } = await request(app)
      .post('/api/assignments/' + work.id + '/submit')
      .set('Authorization', 'Bearer ' + jwt.sign({ id: f.student.id }, process.env.JWT_SECRET))
      .attach('file', Buffer.from('答案'), 'answer.txt')
      .expect(201)
    const uploaded = await request(app)
      .post('/api/courses/' + f.course.id + '/materials')
      .set('Authorization', 'Bearer ' + jwt.sign({ id: f.teacher.id }, process.env.JWT_SECRET))
      .field('title', '课程资料')
      .attach('file', Buffer.from('课程资料'), { filename: 'notes.txt' })
      .expect(201)
    const file = resolveUploadPath(row('materials', uploaded.body.id).file_url, { mustExist: true })
    assert.ok(file)
    return { ...f, work, submission, materialId: uploaded.body.id, file }
  }

  const removed = await createCourseRecords()
  const other = await createCourseRecords()
  await call(removed.teacher, 'delete', '/courses/' + removed.course.id)
  assert.equal(row('courses', removed.course.id), undefined)
  assert.equal(row('assignments', removed.work.id), undefined)
  assert.equal(row('submissions', removed.submission.id), undefined)
  assert.equal(row('materials', removed.materialId), undefined)
  assert.equal(
    db
      .prepare('SELECT count(*) AS count FROM course_students WHERE course_id=?')
      .get(removed.course.id).count,
    0,
  )
  assert.ok(row('users', removed.student.id))

  processCleanupBatch()
  assert.equal(existsSync(removed.file), false)
  assert.equal(existsSync(other.file), true)
  assert.ok(row('materials', other.materialId))
  await call(other.student, 'get', '/courses/' + other.course.id)
  await call(other.student, 'get', '/assignments/' + other.work.id + '/my-submission')
})
