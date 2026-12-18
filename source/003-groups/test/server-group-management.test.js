import {
  assert,
  call,
  db,
  fixture,
  group,
  lockGroups,
  row,
  test,
  user,
} from '../../_shared/test/_support/business-boundaries.js'

test('开放和锁定后删除小组均无需原因', async () => {
  const open = await fixture()
  const openGroup = await group(open)
  await call(open.teacher, 'post', '/courses/' + open.course.id + '/group-formation', {
    action: 'open',
  })
  await call(open.teacher, 'delete', '/groups/' + openGroup.id, {})
  assert.equal(row('course_groups', openGroup.id), undefined)

  const locked = await fixture()
  const lockedGroup = await group(locked)
  await lockGroups(locked.teacher, locked.course.id)
  const url = '/groups/' + lockedGroup.id
  await call(locked.teacher, 'delete', url)
  assert.equal(row('course_groups', lockedGroup.id), undefined)
})

test('小组成员和组长须有效，成员替换失败时回滚整个小组', async () => {
  const { createGroup, updateGroup } = await import('../server/courseGroups.js')
  const f = await fixture(),
    g = await group(f)
  const inactive = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    f.course.id,
    inactive.id,
  )
  db.prepare("UPDATE users SET status='disabled' WHERE id=?").run(inactive.id)
  assert.throws(
    () =>
      createGroup(f.course.id, f.teacher, {
        name: '无效组员',
        member_ids: [inactive.id],
        leader_id: inactive.id,
      }),
    { status: 400 },
  )
  assert.throws(
    () =>
      createGroup(f.course.id, f.teacher, {
        name: '重复组员',
        member_ids: [f.student.id],
        leader_id: f.student.id,
      }),
    { status: 409 },
  )
  assert.throws(
    () =>
      updateGroup(g.id, f.teacher, {
        name: '错误组长',
        member_ids: [f.student.id],
        leader_id: f.teacher.id,
      }),
    { status: 400 },
  )
  const roster = () =>
    db.prepare('SELECT * FROM course_group_members WHERE course_group_id=?').all(g.id)
  const before = [row('course_groups', g.id), roster()]
  db.exec(`CREATE TEMP TRIGGER fail_roster BEFORE INSERT ON course_group_members
    BEGIN SELECT RAISE(ABORT, 'injected roster failure'); END`)
  try {
    assert.throws(
      () =>
        updateGroup(g.id, f.teacher, {
          name: '更新后组名',
          member_ids: [f.student.id],
          leader_id: f.student.id,
        }),
      /injected roster failure/,
    )
    assert.deepEqual([row('course_groups', g.id), roster()], before)
  } finally {
    db.exec('DROP TRIGGER fail_roster')
  }
})

test('锁定后教师编辑和调组无需理由，空组自动移除', async () => {
  const f = await fixture()
  const first = await group(f)
  const peer = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
    f.course.id,
    peer.id,
  )
  const second = await call(
    f.teacher,
    'post',
    '/courses/' + f.course.id + '/groups',
    { name: '第二组', member_ids: [peer.id], leader_id: peer.id },
    201,
  )
  await lockGroups(f.teacher, f.course.id)
  await call(f.teacher, 'put', '/groups/' + first.id, {
    name: '新名称',
    member_ids: [f.student.id],
    leader_id: f.student.id,
  })
  const state = await call(f.teacher, 'post', '/courses/' + f.course.id + '/group-formation', {
    action: 'move',
    student_id: peer.id,
    source_group_id: second.id,
    group_id: first.id,
  })
  assert.equal(state.state, 'locked')
  assert.equal(state.own.length, 1)
  assert.equal(state.own[0].members.length, 2)
  assert.equal(state.own[0].group_label, '新名称')
})
