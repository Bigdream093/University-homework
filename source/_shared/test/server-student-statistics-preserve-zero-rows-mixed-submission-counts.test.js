import {
  assert,
  assignment,
  call,
  db,
  fixture,
  lockGroups,
  test,
  user,
} from './_support/business-boundaries.js'

test('student statistics preserve zero rows, mixed submission counts, course scope and ordering', async () => {
  const { listCourseStudents } = await import('../../002-courses/server/members/queries.js')
  const { BASELINE_SQL } = await import('../../_app/server/scripts/student-stats-baseline.mjs')
  const { createGroup } = await import('../../003-groups/server/courseGroups.js')
  const { saveGroupSnapshot } = await import('../../004-assignments/server/groupSnapshots.js')
  const { publishAssignment } = await import('../../004-assignments/server/assignmentWrites.js')
  const f = await fixture(),
    other = await fixture()
  const member = user('student'),
    zero = user('student')
  for (const actor of [member, zero]) {
    db.prepare('INSERT INTO course_students(course_id,student_id,sort_order) VALUES(?,?,10)').run(
      f.course.id,
      actor.id,
    )
  }
  db.prepare('UPDATE course_students SET sort_order=30 WHERE course_id=? AND student_id=?').run(
    f.course.id,
    f.student.id,
  )
  for (const status of ['returned', 'graded']) {
    const a = await assignment(f)
    db.prepare('INSERT INTO submissions(assignment_id,student_id,status) VALUES(?,?,?)').run(
      a.id,
      f.student.id,
      status,
    )
  }
  const g = createGroup(f.course.id, f.teacher, {
    name: '统计组',
    member_ids: [f.student.id, member.id],
    leader_id: f.student.id,
  })
  createGroup(f.course.id, f.teacher, { member_ids: [zero.id], leader_id: zero.id })
  await lockGroups(f.teacher, f.course.id)
  for (const status of ['submitted', 'returned', null]) {
    const a = await assignment(f, { work_mode: 'group', status: 'draft' })
    saveGroupSnapshot(a.id, f.teacher)
    publishAssignment(a.id, f.teacher)
    const snapshot = db.prepare('SELECT id FROM assignment_groups WHERE assignment_id=?').get(a.id)
    if (status)
      db.prepare('INSERT INTO group_submissions(assignment_group_id,status) VALUES(?,?)').run(
        snapshot.id,
        status,
      )
  }
  const foreignAssignment = await assignment(other)
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    other.course.id,
    f.student.id,
  )
  db.prepare('INSERT INTO submissions(assignment_id,student_id) VALUES(?,?)').run(
    foreignAssignment.id,
    f.student.id,
  )
  db.prepare("UPDATE users SET status='disabled' WHERE id=?").run(member.id)
  const actual = listCourseStudents(f.course.id, f.teacher)
  assert.deepEqual(actual, db.prepare(BASELINE_SQL).all(f.course.id))
  assert.deepEqual(
    actual.map((r) => [r.id, r.submission_count]),
    [
      [member.id, 2],
      [zero.id, 0],
      [f.student.id, 4],
    ],
  )
  assert.equal(actual[0].status, 'disabled')
  assert.deepEqual(await call(f.teacher, 'get', `/courses/${f.course.id}/students`), actual)
  for (const actor of [f.student, f.outsider]) {
    assert.throws(() => listCourseStudents(f.course.id, actor), {
      status: 403,
    })
  }
  // 保留旧排序的 NULL 回退及空课程行为。
  db.prepare('UPDATE course_students SET sort_order=NULL WHERE course_id=?').run(f.course.id)
  assert.deepEqual(
    listCourseStudents(f.course.id, f.teacher),
    db.prepare(BASELINE_SQL).all(f.course.id),
  )
  const empty = await call(f.teacher, 'post', '/courses', { name: '空课程' }, 201)
  assert.deepEqual(listCourseStudents(empty.id, f.teacher), [])
})
