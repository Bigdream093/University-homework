import {
  assert,
  assignment,
  call,
  db,
  extension,
  fixture,
  row,
  test,
} from '../../_shared/test/_support/business-boundaries.js'

test('清空截止和取消待审批延期在同一事务中提交', async () => {
  const { updateAssignment } = await import('../server/assignmentWrites.js')
  const f = await fixture(),
    a = await assignment(f),
    e = await extension(f, a)
  const before = [row('assignments', a.id), row('extension_requests', e.id)]
  db.exec(`CREATE TEMP TRIGGER fail_deadline BEFORE UPDATE ON extension_requests
    BEGIN SELECT RAISE(ABORT, 'injected deadline failure'); END`)
  try {
    assert.throws(
      () => updateAssignment(a.id, f.teacher, { deadline: null }),
      /injected deadline failure/,
    )
    assert.deepEqual([row('assignments', a.id), row('extension_requests', e.id)], before)
  } finally {
    db.exec('DROP TRIGGER fail_deadline')
  }
  const changed = updateAssignment(a.id, f.teacher, { deadline: null })
  assert.equal(changed.cancelled_extension_count, 1)
  assert.equal(row('assignments', a.id).deadline, null)
  assert.equal(row('extension_requests', e.id).status, 'cancelled')
})

test('published and closed assignments freeze work mode even without submissions', async () => {
  const f = await fixture(),
    a = await assignment(f)
  for (const status of ['published', 'closed']) {
    if (status === 'closed') await call(f.teacher, 'post', `/assignments/${a.id}/close`)
    const before = row('assignments', a.id)
    await call(f.teacher, 'put', `/assignments/${a.id}`, { work_mode: 'group' }, 400)
    assert.deepEqual(row('assignments', a.id), before)
  }
  const draft = await assignment(f, { status: 'draft' })
  await call(f.teacher, 'put', `/assignments/${draft.id}`, {
    work_mode: 'group',
  })
  assert.equal(row('assignments', draft.id).work_mode, 'group')
})

test('新建、发布、关闭和重新发布后，学生列表返回对应状态', async () => {
  const f = await fixture()
  const draft = await assignment(f, { status: 'draft' })
  const endpoint = `/assignments/${draft.id}`
  const studentList = () => call(f.student, 'get', `/courses/${f.course.id}/assignments`)
  assert.equal(draft.status, 'draft')
  assert.ok(!(await studentList()).some((item) => item.id === draft.id))
  await call(f.teacher, 'post', endpoint + '/close', {}, 400)

  for (const [action, status, canSubmit] of [
    ['publish', 'published', true],
    ['close', 'closed', false],
    ['publish', 'published', true],
  ]) {
    await call(f.teacher, 'post', endpoint + '/' + action, {})
    const studentView = (await studentList()).find((item) => item.id === draft.id)
    assert.equal(studentView?.status, status, action)
    assert.equal(studentView.can_submit, canSubmit, action)
  }
})
