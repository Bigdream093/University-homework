import {
  assert,
  assignment,
  db,
  extension,
  fixture,
  group,
  lockGroups,
  row,
  test,
} from './_support/business-boundaries.js'

test('teacher services reject wrong roles, foreign owners and archived course writes directly', async () => {
  const {
    createAssignment,
    updateAssignment,
    publishAssignment,
    closeAssignment,
    removeAssignment,
    moveAssignment,
  } = await import('../../004-assignments/server/assignmentWrites.js')
  const { createGroup, updateGroup, removeGroup } =
    await import('../../003-groups/server/courseGroups.js')
  const { saveGroupSnapshot, setGroupSubmitter } =
    await import('../../004-assignments/server/groupSnapshots.js')
  const { archiveCourse } = await import('../../002-courses/server/archive.js')
  const { requestExtension, reviewExtension, withdrawExtension } =
    await import('../server/shared/business/assignmentDeadlines.js')
  const f = await fixture(),
    a = await assignment(f),
    g = await group(f),
    e = await extension(f, a)
  const grouped = await assignment(f, { work_mode: 'group', status: 'draft' })
  await lockGroups(f.teacher, f.course.id)
  saveGroupSnapshot(grouped.id, f.teacher, [g.id])
  const snapshot = db
    .prepare('SELECT id FROM assignment_groups WHERE assignment_id=?')
    .get(grouped.id)
  const groupBody = {
    name: '新组名',
    member_ids: [f.student.id],
    leader_id: f.student.id,
  }
  const operations = [
    (actor) => createAssignment(f.course.id, actor, { title: '新作业' }),
    (actor) => updateAssignment(a.id, actor, { title: '新标题' }),
    (actor) => publishAssignment(a.id, actor),
    (actor) => closeAssignment(a.id, actor),
    (actor) => removeAssignment(a.id, actor),
    (actor) => moveAssignment(a.id, actor, 'up'),
    (actor) => createGroup(f.course.id, actor, groupBody),
    (actor) => updateGroup(g.id, actor, groupBody),
    (actor) => removeGroup(g.id, actor),
    (actor) => saveGroupSnapshot(grouped.id, actor, [g.id]),
    (actor) => setGroupSubmitter(snapshot.id, actor, f.student.id),
    (actor) => reviewExtension(e.id, actor, { status: 'approved' }),
  ]
  for (const actor of [f.student, f.outsider]) {
    for (const operation of operations) assert.throws(() => operation(actor), { status: 403 })
    assert.throws(() => archiveCourse(f.course.id, actor), { status: 403 })
  }
  assert.equal(row('assignments', a.id).title, '边界作业')
  assert.equal(row('course_groups', g.id).name, '第 1 组 · 测试小组')
  archiveCourse(f.course.id, f.teacher)
  for (const operation of operations) assert.throws(() => operation(f.teacher), { status: 409 })
  assert.throws(() => archiveCourse(f.course.id, f.teacher), { status: 409 })
  assert.throws(() => requestExtension(a.id, f.student, { reason: '归档后' }), {
    status: 409,
  })
  assert.throws(() => withdrawExtension(e.id, f.student), { status: 409 })
})
