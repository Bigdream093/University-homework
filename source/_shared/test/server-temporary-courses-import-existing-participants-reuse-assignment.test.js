import {
  ExcelJS,
  app,
  assert,
  assignment,
  call,
  fixture,
  lockGroups,
  login,
  request,
  submissionAction,
  submissionRows,
  test,
} from './_support/unified-workflows.js'

test('temporary courses import existing participants and reuse assignment, grading and archive workflows', async () => {
  const { c: regular, alice, bob, cara } = await fixture()
  assert.equal(regular.course_type, 'regular')
  const course = await call(
    'teacher',
    'post',
    '/courses',
    {
      name: '期末工作坊',
      description: '现场练习',
      code: 'PLAN301',
      semester: '2026 秋季',
      course_type: 'temporary',
      group_enabled: true,
      activity_start_at: '2026-11-27 08:00:00',
      activity_end_at: '2026-11-27 18:00:00',
    },
    201,
  )
  const base = `/courses/${course.id}`
  assert.equal(course.activity_state, 'draft')
  const saved = (await call('teacher', 'get', '/courses')).find(({ id }) => id === course.id)
  assert.equal(saved.semester, '2026 秋季')
  assert.equal(saved.code, 'PLAN301')
  assert.equal(saved.description, '现场练习')
  await call(
    'teacher',
    'put',
    base,
    {
      name: course.name,
      activity_end_at: '2026-11-26 12:00:00',
    },
    400,
  )
  await call('teacher', 'post', base + '/students', { username: 'alice', name: 'alice同学' }, 201)
  await call('teacher', 'get', base + '/notices', undefined, 403)
  await call('teacher', 'get', base + '/materials', undefined, 403)
  await call('teacher', 'get', base + '/questions', undefined, 404)
  async function importRoster(rows, mode) {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('参与者')
    sheet.addRow(['学号', '姓名'])
    sheet.addRows(rows)
    const upload = request(app)
      .post('/api' + base + '/students/import')
      .set('Authorization', 'Bearer ' + (await login('teacher')))
    if (mode) upload.field('mode', mode)
    return upload.attach('file', Buffer.from(await workbook.xlsx.writeBuffer()), 'roster.xlsx')
  }
  const roster = [
    ['bob', 'bob同学'],
    ['alice', 'alice同学'],
    ['bob', 'bob同学'],
    ['cara', ''],
  ]
  const imported = await importRoster(roster)
  assert.equal(imported.status, 200, imported.text)
  assert.equal(imported.body.joined, 1)
  assert.equal(imported.body.duplicated, 2)
  assert.deepEqual(
    imported.body.failed.map(({ row }) => row),
    [5],
  )
  const repeated = await importRoster(roster, 'preview')
  assert.equal(repeated.status, 200, repeated.text)
  assert.equal(repeated.body.joined, 0)
  assert.equal(repeated.body.duplicated, 3)
  assert.equal((await call('teacher', 'get', `/courses/${regular.id}/students`)).length, 3)
  await call('cara', 'get', base, undefined, 403)

  await call(
    'teacher',
    'post',
    base + '/groups',
    {
      name: '无效成员组',
      member_ids: [alice, cara],
      leader_id: alice,
    },
    400,
  )
  const group = await call(
    'teacher',
    'post',
    base + '/groups',
    {
      name: '工作坊小组',
      member_ids: [alice, bob],
      leader_id: alice,
    },
    201,
  )
  const individual = await assignment(course, { title: '个人作业' })
  assert.deepEqual(
    (await call('alice', 'get', base + '/assignments')).map(({ id }) => id),
    [individual.id],
  )
  await lockGroups('teacher', course.id, 2, 2)
  const grouped = await assignment(course, {
    title: '小组作业',
    work_mode: 'group',
    status: 'draft',
  })
  await call('teacher', 'post', `/assignments/${grouped.id}/groups/snapshot`, {
    group_ids: [group.id],
  })
  await call('teacher', 'post', `/assignments/${grouped.id}/publish`)
  assert.equal((await call('teacher', 'get', base)).activity_state, 'active')
  assert.equal((await call('alice', 'get', base + '/assignments')).length, 2)
  const personalSubmission = await call(
    'alice',
    'post',
    `/assignments/${individual.id}/submit`,
    { content: '个人答案' },
    201,
  )
  const groupSubmission = await call(
    'alice',
    'post',
    `/assignments/${grouped.id}/submit`,
    { content: '小组答案' },
    201,
  )
  for (const a of [individual, grouped]) await call('teacher', 'post', `/assignments/${a.id}/close`)
  assert.equal((await call('teacher', 'get', base)).activity_state, 'ended')
  await submissionAction('teacher', 'grade', grouped.id, groupSubmission.api_base, { score: 91 })
  await submissionAction('teacher', 'grade', individual.id, personalSubmission.api_base, {
    score: 86,
  })

  const copy = await call('teacher', 'post', base + '/copy', { name: '下次工作坊' }, 201)
  const copyBase = `/courses/${copy.id}`
  const copyCourse = await call('teacher', 'get', copyBase)
  assert.notEqual(copyCourse.id, course.id)
  assert.equal(copyCourse.course_type, 'temporary')
  assert.equal(copyCourse.activity_state, 'draft')
  assert.equal(copyCourse.activity_end_at, null)
  assert.equal(copyCourse.description, course.description)
  assert.deepEqual(await call('teacher', 'get', copyBase + '/students'), [])
  assert.deepEqual(await call('teacher', 'get', copyBase + '/groups'), [])
  const drafts = await call('teacher', 'get', copyBase + '/assignments')
  assert.deepEqual(drafts.map((row) => row.work_mode).sort(), ['group', 'individual'])
  for (const draft of drafts) {
    assert.equal(draft.status, 'draft')
    assert.equal(draft.deadline, null)
    assert.deepEqual(await submissionRows('teacher', draft.id), [])
  }
  await call('teacher', 'post', base + '/archive')
  assert.equal((await call('alice', 'get', base)).activity_state, 'archived')
  assert.equal((await importRoster(roster)).status, 409)
  await call(
    'alice',
    'post',
    `/assignments/${individual.id}/submit`,
    { content: '归档后重交' },
    409,
  )
  assert.equal((await submissionRows('teacher', grouped.id))[0].score, 91)
  assert.equal((await submissionRows('teacher', individual.id))[0].score, 86)
  await call('teacher', 'post', base + '/restore')
  assert.equal((await call('teacher', 'get', base)).activity_state, 'ended')
})
