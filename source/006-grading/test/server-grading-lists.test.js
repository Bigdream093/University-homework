import {
  assert,
  assignment,
  call,
  db,
  fixture,
  lockGroups,
  submissionAction,
  submit,
  test,
} from '../../_shared/test/_support/unified-workflows.js'

test('late filter combines with grading status instead of replacing it', async () => {
  const { c } = await fixture(),
    a = await assignment(c, { deadline: '2020-01-01 00:00:00' }),
    submitted = await submit('alice', a, 'late-filter-key')
  assert.equal(submitted.status, 201, submitted.text)
  assert.equal(submitted.body.is_late, 1)

  const pending = await call(
    'teacher',
    'get',
    `/assignments/${a.id}/submissions?status=submitted&late=1`,
  )
  assert.equal(pending.total, 1)
  assert.equal(pending.rows[0].status, 'submitted')
  assert.equal(pending.counts.late, 1)

  await submissionAction('teacher', 'grade', a.id, submitted.body.api_base, {
    score: 88,
  })
  const graded = await call(
    'teacher',
    'get',
    `/assignments/${a.id}/submissions?status=graded&late=1`,
  )
  assert.equal(graded.total, 1)
  assert.equal(graded.rows[0].status, 'graded')
  assert.equal(graded.rows[0].is_late, 1)

  const noLongerPending = await call(
    'teacher',
    'get',
    `/assignments/${a.id}/submissions?status=submitted&late=1`,
  )
  assert.equal(noLongerPending.total, 0)
})

test('teacher pending-review counts exclude test students and test-only groups', async () => {
  const { c } = await fixture()
  await call(
    'teacher',
    'post',
    '/courses/' + c.id + '/students',
    { username: 'review_tester', name: '测试员账号' },
    201,
  )
  const individual = await assignment(c)
  await submit('alice', individual, 'review-real-student')
  await submit('review_tester', individual, 'review-test-student')
  let progress = (await call('teacher', 'get', '/courses/' + c.id + '/assignments')).find(
    (row) => row.id === individual.id,
  )
  assert.equal(progress.pending_review_count, 1)
  const nearest = await assignment(c, {
    title: '最近截止作业',
    deadline: '2098-01-01 00:00:00',
  })
  await submit('alice', nearest, 'review-nearest-real-student')
  await submit('review_tester', nearest, 'review-nearest-test-student')
  const courseSummary = (await call('teacher', 'get', '/courses')).find((row) => row.id === c.id)
  assert.equal(courseSummary.student_count, 3)
  assert.equal(courseSummary.latest_assignment_id, nearest.id)
  assert.equal(courseSummary.latest_assignment_title, '最近截止作业')
  assert.equal(courseSummary.latest_expected_count, 3)
  assert.equal(courseSummary.latest_unsubmitted_count, 2)
  assert.equal(courseSummary.pending_review_count, 2)
  assert.equal((await call('teacher', 'get', '/courses/' + c.id)).student_count, 3)

  const f = await fixture()
  await call(
    'teacher',
    'post',
    '/courses/' + f.c.id + '/students',
    { username: 'group_review_tester', name: '测试员账号' },
    201,
  )
  const testerId = db.prepare("SELECT id FROM users WHERE username='group_review_tester'").get().id
  const realGroup = await call(
    'teacher',
    'post',
    '/courses/' + f.c.id + '/groups',
    { name: '真实组', member_ids: [f.alice, f.bob, f.cara], leader_id: f.alice },
    201,
  )
  const testerGroup = await call(
    'teacher',
    'post',
    '/courses/' + f.c.id + '/groups',
    { name: '测试组', member_ids: [testerId], leader_id: testerId },
    201,
  )
  const groupAssignment = await assignment(f.c, {
    work_mode: 'group',
    status: 'draft',
  })
  await lockGroups('teacher', f.c.id)
  await call('teacher', 'post', '/assignments/' + groupAssignment.id + '/groups/snapshot', {
    group_ids: [realGroup.id, testerGroup.id],
  })
  await call('teacher', 'post', '/assignments/' + groupAssignment.id + '/publish')
  await submit('alice', groupAssignment, 'review-real-group')
  await submit('group_review_tester', groupAssignment, 'review-test-group')
  progress = (await call('teacher', 'get', '/courses/' + f.c.id + '/assignments')).find(
    (row) => row.id === groupAssignment.id,
  )
  assert.equal(progress.pending_review_count, 1)
  const groupSummary = (await call('teacher', 'get', '/courses')).find((row) => row.id === f.c.id)
  assert.equal(groupSummary.student_count, 3)
  assert.equal(groupSummary.latest_expected_count, 1)
  assert.equal(groupSummary.latest_unsubmitted_count, 0)
  assert.equal(groupSummary.pending_review_count, 1)
})
