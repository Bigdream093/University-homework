import {
  assert,
  assignment,
  call,
  db,
  group,
  lockGroups,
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
  await call(f.teacher, 'put', '/assignments/' + draft.id, { work_mode: 'group' }, 409)
  await group(f)
  await lockGroups(f.teacher, f.course.id)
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

test('学生卡片仅返回基本信息，重交限制、退回和个人课程待办一致', async () => {
  const f = await fixture()
  const a = await assignment(f, {
    description: '<p>仅作业详情可见的正文</p>',
    description_format: 'html',
    allow_resubmit_count: 0,
  })
  const e = await extension(f, a)
  db.prepare("UPDATE extension_requests SET status='approved',approved_deadline=? WHERE id=?").run(
    '2099-02-01 00:00:00',
    e.id,
  )
  const listCard = async () =>
    (await call(f.student, 'get', `/courses/${f.course.id}/assignments`)).find(
      (item) => item.id === a.id,
    )
  const courseCard = async () =>
    (await call(f.student, 'get', '/my/courses')).find((item) => item.id === f.course.id)

  const card = await listCard()
  assert.equal(card.assignment_summary, '作业任务说明')
  for (const field of [
    'description',
    'description_summary',
    'required_answer',
    'required_questions',
  ])
    assert.equal(Object.hasOwn(card, field), false, field)
  assert.equal(card.can_submit, true)
  assert.equal(card.effective_deadline, '2099-02-01 00:00:00')
  assert.equal((await courseCard()).pending_count, 1)
  assert.equal((await courseCard()).next_deadline, card.effective_deadline)

  db.prepare('INSERT INTO submissions(assignment_id,student_id,status) VALUES(?,?,?)').run(
    a.id,
    f.student.id,
    'submitted',
  )
  assert.equal((await listCard()).can_submit, false)
  assert.equal((await courseCard()).pending_count, 0)
  db.prepare(
    "UPDATE submissions SET status='returned',returned_reason=? WHERE assignment_id=?",
  ).run('补全图纸', a.id)
  const returned = await listCard()
  assert.equal(returned.can_submit, true)
  assert.equal(returned.returned_reason, '补全图纸')
  assert.equal((await courseCard()).returned_count, 1)
})
