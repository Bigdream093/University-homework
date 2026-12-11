import {
  PNG_1PX,
  app,
  assert,
  assignment,
  call,
  db,
  diskPath,
  fixture,
  fs,
  loginForTest,
  nowText,
  path,
  processCleanupBatch,
  request,
  submitWithPreviews,
  test,
} from '../../_shared/test/_support/unified-workflows.js'

test('withdrawing deletes only course-owned records and preserves the account', async () => {
  const { c, alice } = await fixture()
  const a = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/assignments',
    {
      assignment_summary: '作业任务说明',
      title: '清理测试',
      type: 'document',
      status: 'published',
      allow_resubmit_count: -1,
      deadline: '2099-01-01 00:00:00',
      require_preview_image: true,
      preview_max_count: 2,
    },
    201,
  )
  const submitted = await submitWithPreviews('alice', a, 'remove-preview', [PNG_1PX])
  assert.equal(submitted.status, 201, submitted.text)
  const notice = await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/notices',
    { title: '阅读记录', status: 'published' },
    201,
  )
  await call('alice', 'post', '/notices/' + notice.id + '/read', {})
  const stored = db.prepare('SELECT file_url FROM submissions WHERE id=?').get(submitted.body.id)
  const preview = db
    .prepare(
      'SELECT file_url,thumbnail_url FROM submission_preview_images WHERE submission_history_id=(SELECT id FROM submission_history WHERE submission_id=? ORDER BY id DESC LIMIT 1)',
    )
    .get(submitted.body.id)
  const before = db
    .prepare('SELECT status,password_hash,auth_version FROM users WHERE id=?')
    .get(alice)
  const other = await call(
    'teacher',
    'post',
    '/courses',
    { name: '保留的课程', semester: '2026 秋季' },
    201,
  )
  assert.equal(other.semester, '2026 秋季')
  await call(
    'teacher',
    'post',
    '/courses/' + other.id + '/students',
    { username: 'alice', name: '学生甲' },
    201,
  )
  const otherAssignment = await assignment(other)
  const otherSubmission = await call(
    'alice',
    'post',
    '/assignments/' + otherAssignment.id + '/submit',
    { content: '另一门课的作业' },
    201,
  )
  const teacher = db.prepare("SELECT id FROM users WHERE username='teacher'").get().id
  db.prepare(
    'INSERT INTO absence_grade_marks(assignment_id,student_id,graded_by,graded_at) VALUES(?,?,?,?)',
  ).run(a.id, alice, teacher, nowText())
  await call(
    'teacher',
    'get',
    '/courses/' + c.id + '/students/' + alice + '/removal-impact',
    undefined,
    404,
  )
  await call('teacher', 'put', '/students/' + alice + '/status', { status: 'disabled' }, 404)
  const physicalFiles = [stored.file_url, preview.file_url, preview.thumbnail_url].map((key) => {
    assert.ok(key, '删除前必须存在源文件、原图和缩略图引用')
    const file = diskPath(key)
    assert.ok(file && path.isAbsolute(file))
    assert.equal(fs.existsSync(file), true, '删除前物理文件必须存在')
    return file
  })
  await call('teacher', 'delete', '/courses/' + c.id + '/students/' + alice)
  await call('alice', 'get', '/courses/' + c.id, undefined, 403)
  assert.ok((await call('alice', 'get', '/my/courses')).some((row) => row.id === other.id))
  assert.equal(
    (await call('alice', 'get', '/assignments/' + otherAssignment.id + '/my-submission')).id,
    otherSubmission.id,
  )
  assert.deepEqual(
    db.prepare('SELECT status,password_hash,auth_version FROM users WHERE id=?').get(alice),
    before,
  )
  assert.equal(
    db
      .prepare(
        'SELECT count(*) AS count FROM absence_grade_marks WHERE assignment_id=? AND student_id=?',
      )
      .get(a.id, alice).count,
    0,
  )
  assert.equal(
    db
      .prepare('SELECT count(*) count FROM submissions WHERE student_id=? AND assignment_id=?')
      .get(alice, a.id).count,
    0,
  )
  assert.equal(
    db
      .prepare('SELECT count(*) count FROM notice_reads WHERE notice_id=? AND student_id=?')
      .get(notice.id, alice).count,
    0,
  )
  processCleanupBatch()
  for (const file of physicalFiles)
    assert.equal(fs.existsSync(file), false, `删除后文件仍残留：${file}`)
  const soloName = 'last-course-withdrawal'
  await call(
    'teacher',
    'post',
    '/courses/' + other.id + '/students',
    { username: soloName, name: '唯一课程学生' },
    201,
  )
  const solo = db
    .prepare('SELECT id, password_hash, auth_version FROM users WHERE username=?')
    .get(soloName)
  await call(soloName, 'get', '/courses/' + other.id)
  await call('teacher', 'delete', '/courses/' + other.id + '/students/' + solo.id)
  assert.deepEqual(await call(soloName, 'get', '/my/courses'), [])
  const signedIn = await loginForTest(request, app, soloName)
  assert.equal(signedIn.body.user.id, solo.id)
  const account = db
    .prepare('SELECT id, password_hash, auth_version, status FROM users WHERE id=?')
    .get(solo.id)
  assert.deepEqual(account, { ...solo, status: 'active' })
  assert.deepEqual(db.pragma('foreign_key_check'), [])
})

test('名单重置密码后旧登录凭证失效，初始密码可重新登录', async () => {
  const { c, bob } = await fixture()
  await call('bob', 'put', '/auth/password', {
    oldPassword: '123456',
    newPassword: 'new-test-password',
  })
  const { body: previous } = await loginForTest(request, app, 'bob', 'new-test-password')
  const endpoint = '/api/courses/' + c.id
  const readCourse = (token) =>
    request(app)
      .get(endpoint)
      .set('Authorization', 'Bearer ' + token)

  await readCourse(previous.token).expect(200)
  await call('teacher', 'post', '/students/' + bob + '/reset-password')
  await readCourse(previous.token).expect(401)
  const { body: current } = await loginForTest(request, app, 'bob')
  await readCourse(current.token).expect(200)
})
