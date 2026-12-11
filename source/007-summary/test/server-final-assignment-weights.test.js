import {
  assert,
  assignment,
  call,
  db,
  fixture,
  test,
  user,
} from '../../_shared/test/_support/business-boundaries.js'

test('更换期末作业时按本次选择校验权重，不能取消期末或设置零占比', async () => {
  const { saveGradeConfig } = await import('../server/summaryService.js')
  const f = await fixture()
  const current = await assignment(f)
  const course = db.prepare('SELECT * FROM courses WHERE id=?').get(current.course_id)
  db.prepare('UPDATE assignments SET grade_weight=40 WHERE id=?').run(current.id)
  const oldFinalId = Number(
    db
      .prepare(
        "INSERT INTO assignments(course_id,title,type,status,is_final,grade_weight) VALUES(?,'旧期末','online','published',1,0)",
      )
      .run(course.id).lastInsertRowid,
  )
  const config = { daily_ratio: 40, final_ratio: 60, grade_absent_mode: 'zero' }
  saveGradeConfig(course, {
    ...config,
    final_assignment_id: current.id,
    weights: [
      { assignment_id: current.id, grade_weight: 0 },
      { assignment_id: oldFinalId, grade_weight: 40 },
    ],
  })
  assert.equal(
    db.prepare('SELECT is_final FROM assignments WHERE id=?').get(current.id).is_final,
    1,
  )
  assert.equal(
    db.prepare('SELECT is_final FROM assignments WHERE id=?').get(oldFinalId).is_final,
    0,
  )
  assert.throws(
    () =>
      saveGradeConfig(course, {
        ...config,
        final_assignment_id: oldFinalId,
        weights: [{ assignment_id: current.id, grade_weight: 39 }],
      }),
    /必须等于平时占比/,
  )
  assert.equal(
    db.prepare('SELECT is_final FROM assignments WHERE id=?').get(current.id).is_final,
    1,
  )
  assert.throws(() => saveGradeConfig(course, { ...config, final_assignment_id: null }), /必须指定/)
  assert.throws(
    () =>
      saveGradeConfig(course, {
        daily_ratio: 100,
        final_ratio: 0,
        final_assignment_id: current.id,
      }),
    /期末占比必须大于/,
  )
  assert.equal(
    db.prepare('SELECT count(*) n FROM assignments WHERE course_id=? AND is_final=1').get(course.id)
      .n,
    1,
  )
})

test('分组期末分别处理未交小组与未安排学生，确认后按 0 分定分', async () => {
  const f = await fixture()
  const unassigned = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    f.course.id,
    unassigned.id,
  )
  const final = await assignment(f)
  db.prepare("UPDATE assignments SET work_mode='group',deadline=? WHERE id=?").run(
    '2000-01-01 00:00:00',
    final.id,
  )
  const group = db
    .prepare(
      "INSERT INTO assignment_groups(assignment_id,name,created_at) VALUES(?,'期末组',datetime('now'))",
    )
    .run(final.id).lastInsertRowid
  db.prepare(
    'INSERT INTO assignment_group_members(assignment_group_id,assignment_id,student_id,username_snapshot,name_snapshot) VALUES(?,?,?,?,?)',
  ).run(group, final.id, f.student.id, 'student', '组员')
  await call(f.teacher, 'put', `/courses/${f.course.id}/grade-config`, {
    daily_ratio: 0,
    final_ratio: 100,
    final_assignment_id: final.id,
  })
  const summary = () => call(f.teacher, 'get', `/courses/${f.course.id}/summary`)
  const before = await summary()
  assert.deepEqual(
    before.students.map((student) => student.cells[final.id].status),
    ['missing', 'not_assigned'],
  )
  assert(before.students.every((student) => student.scores.total_score === null))
  const endpoint = `/assignments/${final.id}/absence-zero`
  await call(f.teacher, 'post', endpoint, { kind: 'individual', student_id: f.student.id }, 409)
  await call(f.teacher, 'post', endpoint, { kind: 'group', assignment_group_id: group })
  await call(f.teacher, 'post', endpoint, { kind: 'individual', student_id: unassigned.id })
  const after = await summary()
  assert(after.students.every((student) => student.cells[final.id].absence_graded))
  assert.deepEqual(
    after.students.map((student) => student.scores.total_score),
    [0, 0],
  )
})
