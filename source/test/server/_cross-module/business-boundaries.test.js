import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'
import request from 'supertest'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mohen-boundaries-'))
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'business-boundaries-test-secret'
process.env.DATA_DIR = dir
process.env.UPLOAD_DIR = path.join(dir, 'uploads')
const { app } = await import('../../../server/src/server.js')
const { db } = await import('../../../server/src/database/db.js')
after(() => {
  db.close()
  fs.rmSync(dir, { recursive: true, force: true })
})

let sequence = 0
function user(role) {
  const username = `boundary-${++sequence}`
  const { lastInsertRowid: id } = db
    .prepare(
      'INSERT INTO users(username,name,password_hash,role) VALUES(?,?,?,?)',
    )
    .run(username, username, 'unused-test-hash', role)
  return { id, role }
}
async function call(actor, method, url, body, status = 200) {
  const response = await request(app)
    [method]('/api' + url)
    .set(
      'Authorization',
      `Bearer ${jwt.sign({ id: actor.id }, process.env.JWT_SECRET)}`,
    )
    .send(body)
  assert.equal(response.status, status, `${method} ${url}: ${response.text}`)
  return response.body
}
async function fixture() {
  const teacher = user('teacher'),
    student = user('student'),
    outsider = user('teacher')
  const course = await call(
    teacher,
    'post',
    '/courses',
    { name: '边界测试' },
    201,
  )
  db.prepare(
    'INSERT INTO course_students(course_id,student_id) VALUES(?,?)',
  ).run(course.id, student.id)
  return { teacher, student, outsider, course }
}
async function assignment(f, body = {}) {
  return call(
    f.teacher,
    'post',
    `/courses/${f.course.id}/assignments`,
    {
      assignment_summary: '作业任务说明',
      title: '边界作业',
      type: 'online',
      status: 'published',
      deadline: '2099-01-01 00:00:00',
      ...body,
    },
    201,
  )
}
async function group(f) {
  return call(
    f.teacher,
    'post',
    `/courses/${f.course.id}/groups`,
    {
      name: '测试小组',
      member_ids: [f.student.id],
      leader_id: f.student.id,
    },
    201,
  )
}
async function lockGroups(teacher, courseId, min = 1, max = 6) {
  const endpoint = '/courses/' + courseId + '/group-formation'
  await call(teacher, 'post', endpoint, { action: 'open', min_size: min, max_size: max })
  await call(teacher, 'post', endpoint, { action: 'review' })
  await call(teacher, 'post', endpoint, { action: 'lock' })
}

async function extension(f, a) {
  return call(
    f.student,
    'post',
    `/assignments/${a.id}/extensions`,
    {
      reason: '需要更多时间',
      requested_deadline: '2099-02-01 00:00:00',
    },
    201,
  )
}
function row(table, id) {
  return db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id)
}

test('published and closed assignments freeze work mode even without submissions', async () => {
  const f = await fixture(),
    a = await assignment(f)
  for (const status of ['published', 'closed']) {
    if (status === 'closed')
      await call(f.teacher, 'post', `/assignments/${a.id}/close`)
    const before = row('assignments', a.id)
    await call(
      f.teacher,
      'put',
      `/assignments/${a.id}`,
      { work_mode: 'group' },
      400,
    )
    assert.deepEqual(row('assignments', a.id), before)
  }
  const draft = await assignment(f, { status: 'draft' })
  await call(f.teacher, 'put', `/assignments/${draft.id}`, {
    work_mode: 'group',
  })
  assert.equal(row('assignments', draft.id).work_mode, 'group')
})

test('deleting a course group requires a reason only when locked', async () => {
  const open = await fixture()
  const openGroup = await group(open)
  await call(open.teacher, 'post', '/courses/' + open.course.id + '/group-formation', { action: 'open' })
  await call(open.teacher, 'delete', '/groups/' + openGroup.id, {})
  assert.equal(row('course_groups', openGroup.id), undefined)

  const locked = await fixture()
  const lockedGroup = await group(locked)
  await lockGroups(locked.teacher, locked.course.id)
  const url = '/groups/' + lockedGroup.id
  await call(locked.teacher, 'delete', url, {}, 400)
  assert.ok(row('course_groups', lockedGroup.id))
  await call(locked.teacher, 'delete', url, { reason: '重新分组' })
  assert.equal(row('course_groups', lockedGroup.id), undefined)
})

test('students cannot request or join a group whose leader was disabled', async () => {
  const f = await fixture()
  const newcomer = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(f.course.id, newcomer.id)
  const url = '/courses/' + f.course.id + '/group-formation'
  const original = await group(f)
  await call(f.teacher, 'post', url, { action: 'open', min_size: 1, max_size: 3 })
  await call(f.student, 'post', url, { action: 'invite', group_id: original.id, student_id: newcomer.id })
  const initial = await call(newcomer, 'get', url)
  assert.equal(initial.available[0].id, original.id)
  db.prepare("UPDATE users SET status='disabled' WHERE id=?").run(f.student.id)
  const after = await call(newcomer, 'get', url)
  assert.equal(after.available.length, 0)
  await call(newcomer, 'post', url, { action: 'request', group_id: original.id }, 409)
  await call(newcomer, 'post', url, { action: 'accept', request_id: initial.requests[0].id }, 409)
  await call(newcomer, 'post', url, { action: 'reject', request_id: initial.requests[0].id })
})

test('a stale rules save cannot reopen formation after another tab stops it', async () => {
  const f = await fixture()
  const url = '/courses/' + f.course.id + '/group-formation'
  const change = (body, status) => call(f.teacher, 'post', url, body, status)
  await change({ action: 'open', min_size: 1, max_size: 4 })
  const updated = await change({ action: 'save_rules', min_size: 1, max_size: 3 })
  assert.equal(updated.max_size, 3)
  await change({ action: 'review' })
  await change({ action: 'save_rules', min_size: 1, max_size: 2 }, 409)
  const stopped = await call(f.teacher, 'get', url)
  assert.equal(stopped.state, 'review')
  assert.equal(stopped.max_size, 3)
})

test('lock and snapshot readiness reject empty, newly enrolled and inactive rosters', async () => {
  const f = await fixture()
  const url = '/courses/' + f.course.id + '/group-formation'
  const change = (body, status) => call(f.teacher, 'post', url, body, status)
  const eligible = (student, status) =>
    db.prepare('UPDATE users SET status=? WHERE id=?').run(status, student.id)
  eligible(f.student, 'disabled')
  await change({ action: 'open', min_size: 1, max_size: 2 })
  const empty = await change({ action: 'review' })
  assert.match(empty.grouping_issue, /没有有效在课/)
  await change({ action: 'lock' }, 409)
  eligible(f.student, 'active')
  await group(f)
  await change({ action: 'lock' })
  const draft = await assignment(f, { status: 'draft', work_mode: 'group' })
  const snapshot = '/assignments/' + draft.id + '/groups/snapshot'
  await call(f.teacher, 'post', snapshot, {})
  const newcomer = user('student')
  db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(f.course.id, newcomer.id)
  const missing = await call(f.teacher, 'get', url)
  assert.equal(missing.state, 'locked')
  assert.match(missing.grouping_issue, /还有 1 人未分组/)
  await call(f.teacher, 'post', snapshot, {}, 409)
  eligible(f.student, 'disabled')
  const inactive = await call(f.teacher, 'get', url)
  assert.match(inactive.grouping_issue, /无效或重复/)
  await call(f.teacher, 'post', snapshot, {}, 409)
  const saved = await call(f.teacher, 'get', '/assignments/' + draft.id + '/groups')
  assert.equal(saved.length, 1)
  assert.equal(saved[0].members[0].id, f.student.id)
})

test('fixed groups require exact sizes and a first publication requires the current locked roster', async () => {
  const f = await fixture()
  const classmates = [user('student'), user('student')]
  for (const student of classmates)
    db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)')
      .run(f.course.id, student.id)
  const groupUrl = `/courses/${f.course.id}/groups`
  const formationUrl = `/courses/${f.course.id}/group-formation`
  const first = await call(f.teacher, 'post', groupUrl, {
    member_ids: [f.student.id, classmates[0].id], leader_id: f.student.id,
  }, 201)
  const second = await call(f.teacher, 'post', groupUrl, {
    member_ids: [classmates[1].id], leader_id: classmates[1].id,
  }, 201)
  assert.equal(row('course_groups', first.id).name, '第 1 组')
  assert.equal(row('course_groups', second.id).name, '第 2 组')
  const act = (body, status) => call(f.teacher, 'post', formationUrl, body, status)
  await act({ action: 'open', min_size: 2, max_size: 2 })
  await act({ action: 'review' })
  await act({ action: 'lock', reason: '人数不足' }, 409)
  await lockGroups(f.teacher, f.course.id, 1, 2)
  const draft = await assignment(f, { status: 'draft', work_mode: 'group' })
  const snapshot = `/assignments/${draft.id}/groups/snapshot`
  const publish = `/assignments/${draft.id}/publish`
  await call(f.teacher, 'post', snapshot, {})
  await act({ action: 'open' })
  await call(f.teacher, 'post', publish, {}, 409)
  await call(f.teacher, 'put', `/groups/${second.id}`, {
    name: '资料整理', member_ids: [classmates[1].id], leader_id: classmates[1].id,
  })
  assert.equal(row('course_groups', second.id).name, '第 2 组 · 资料整理')
  await act({ action: 'review' })
  await act({ action: 'lock' })
  await call(f.teacher, 'post', publish, {}, 409)
  await call(f.teacher, 'post', snapshot, {})
  await call(f.teacher, 'post', publish, {})
  assert.deepEqual(JSON.parse(row('assignments', draft.id).groups_unassigned_json), [])
})

test('invalid group publication leaves draft and lock unchanged, including failed create', async () => {
  const f = await fixture(),
    g = await group(f)
  await lockGroups(f.teacher, f.course.id)
  const beforeCount = db.prepare('SELECT count(*) n FROM assignments').get().n
  await call(
    f.teacher,
    'post',
    `/courses/${f.course.id}/assignments`,
    {
      assignment_summary: '作业任务说明',
      title: '直接发布失败',
      work_mode: 'group',
      status: 'published',
    },
    400,
  )
  assert.equal(
    db.prepare('SELECT count(*) n FROM assignments').get().n,
    beforeCount,
  )
  for (const invalid of ['missing', 'empty', 'submitter', 'unenrolled']) {
    const a = await assignment(f, { work_mode: 'group', status: 'draft' })
    if (invalid !== 'missing') {
      await call(f.teacher, 'post', `/assignments/${a.id}/groups/snapshot`, {
        group_ids: [g.id],
      })
      const snapshot = db
        .prepare('SELECT id FROM assignment_groups WHERE assignment_id=?')
        .get(a.id)
      if (invalid === 'empty')
        db.prepare(
          'DELETE FROM assignment_group_members WHERE assignment_group_id=?',
        ).run(snapshot.id)
      if (invalid === 'submitter')
        db.prepare(
          'UPDATE assignment_groups SET submitter_id=? WHERE id=?',
        ).run(f.teacher.id, snapshot.id)
      if (invalid === 'unenrolled')
        db.prepare(
          'DELETE FROM course_students WHERE course_id=? AND student_id=?',
        ).run(f.course.id, f.student.id)
    }
    const before = row('assignments', a.id)
    await call(f.teacher, 'post', `/assignments/${a.id}/publish`, {}, 400)
    assert.deepEqual(row('assignments', a.id), before, invalid)
  }
})

for (const failingTable of ['extension_requests', 'notices']) {
  test(`archive rolls all three tables back when ${failingTable} update fails`, async () => {
    const f = await fixture(),
      a = await assignment(f),
      e = await extension(f, a)
    const n = await call(
      f.teacher,
      'post',
      `/courses/${f.course.id}/notices`,
      {
        title: '定时通知',
        status: 'scheduled',
        scheduled_at: '2099-01-01 00:00:00',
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
        .set(
          'Authorization',
          `Bearer ${jwt.sign({ id: f.teacher.id }, process.env.JWT_SECRET)}`,
        )
        .set('X-Client-Reference', requestId)
        .send({})
      assert.equal(failedArchive.status, 500)
      assert.equal(failedArchive.body.request_id, requestId)
      assert.deepEqual(
        [
          row('courses', f.course.id),
          row('extension_requests', e.id),
          row('notices', n.id),
        ],
        before,
      )
      const { archiveCourse } = await import('../../../server/src/modules/courses/archive.js')
      assert.throws(
        () => archiveCourse(f.course.id, f.teacher),
        /injected archive failure/,
      )
      assert.deepEqual(
        [
          row('courses', f.course.id),
          row('extension_requests', e.id),
          row('notices', n.id),
        ],
        before,
      )
    } finally {
      db.exec('DROP TRIGGER fail_archive')
    }
    await call(f.teacher, 'post', `/courses/${f.course.id}/archive`)
    assert.equal(row('courses', f.course.id).status, 'archived')
    assert.equal(row('extension_requests', e.id).status, 'cancelled')
    assert.equal(row('notices', n.id).status, 'draft')
    assert.equal(row('notices', n.id).scheduled_at, null)
  })
}

test('snapshot replacement rolls back deleted and newly inserted groups on foreign group', async () => {
  const f = await fixture(),
    other = await fixture()
  const g = await group(f),
    foreign = await group(other)
  await lockGroups(f.teacher, f.course.id)
  const a = await assignment(f, { work_mode: 'group', status: 'draft' })
  await call(f.teacher, 'post', `/assignments/${a.id}/groups/snapshot`, {
    group_ids: [g.id],
  })
  const readSnapshot = () => ({
    groups: db
      .prepare(
        'SELECT * FROM assignment_groups WHERE assignment_id=? ORDER BY id',
      )
      .all(a.id),
    members: db
      .prepare(
        'SELECT * FROM assignment_group_members WHERE assignment_id=? ORDER BY student_id',
      )
      .all(a.id),
  })
  const before = readSnapshot()
  await call(
    f.teacher,
    'post',
    `/assignments/${a.id}/groups/snapshot`,
    { group_ids: [g.id, foreign.id] },
    400,
  )
  assert.deepEqual(readSnapshot(), before)
  const { saveGroupSnapshot } = await import('../../../server/src/modules/assignments/groupSnapshots.js')
  assert.throws(() => saveGroupSnapshot(a.id, f.teacher, [g.id, foreign.id]), {
    status: 400,
  })
  assert.deepEqual(readSnapshot(), before)
})

test('closed assignment rejects approval but allows rejection; duplicate decisions preserve result', async () => {
  const f = await fixture(),
    a = await assignment(f),
    e = await extension(f, a)
  await call(f.teacher, 'post', `/assignments/${a.id}/close`)
  const before = row('extension_requests', e.id)
  await call(
    f.teacher,
    'post',
    `/extensions/${e.id}/decision`,
    { status: 'approved' },
    409,
  )
  assert.deepEqual(row('extension_requests', e.id), before)
  await call(f.teacher, 'post', `/extensions/${e.id}/decision`, {
    status: 'rejected',
    decision_reason: '作业已关闭',
  })
  const rejected = row('extension_requests', e.id)
  assert.equal(rejected.status, 'rejected')
  const studentExtensions = await call(f.student, 'get', `/assignments/${a.id}/extensions`)
  assert.equal(studentExtensions.find((item) => item.id === e.id)?.status, 'rejected')
  await call(
    f.teacher,
    'post',
    `/extensions/${e.id}/decision`,
    { status: 'approved' },
    409,
  )
  assert.deepEqual(row('extension_requests', e.id), rejected)
})

test('outsider teacher and enrolled student cannot mutate teacher-owned operations', async () => {
  const f = await fixture(),
    a = await assignment(f),
    e = await extension(f, a)
  for (const actor of [f.outsider, f.student]) {
    await call(actor, 'put', `/assignments/${a.id}`, { title: '越权' }, 403)
    await call(actor, 'post', `/assignments/${a.id}/publish`, {}, 403)
    await call(actor, 'post', `/courses/${f.course.id}/archive`, {}, 403)
    await call(
      actor,
      'post',
      `/extensions/${e.id}/decision`,
      { status: 'approved' },
      403,
    )
    await call(
      actor,
      'post',
      `/courses/${f.course.id}/groups`,
      {
        name: '越权',
        member_ids: [f.student.id],
        leader_id: f.student.id,
      },
      403,
    )
  }
  assert.equal(row('courses', f.course.id).status, 'active')
  assert.equal(row('assignments', a.id).title, '边界作业')
  assert.equal(row('extension_requests', e.id).status, 'pending')
})

test('extension services enforce ownership, state and deadlines without HTTP middleware', async () => {
  const { requestExtension, reviewExtension, withdrawExtension } =
    await import('../../../server/src/shared/business/assignmentDeadlines.js')
  const f = await fixture(),
    a = await assignment(f)
  const body = {
    reason: '直接申请',
    requested_deadline: '2099-02-01 00:00:00',
  }
  assert.throws(() => requestExtension(a.id, f.teacher, body), { status: 403 })
  const e = requestExtension(a.id, f.student, body)
  assert.throws(() => requestExtension(a.id, f.student, body), { status: 409 })
  const before = row('extension_requests', e.id)
  for (const actor of [f.student, f.outsider]) {
    assert.throws(() => reviewExtension(e.id, actor, { status: 'approved' }), {
      status: 403,
    })
  }
  for (const deadline of ['invalid', '2000-01-01 00:00:00', a.deadline]) {
    assert.throws(
      () =>
        reviewExtension(e.id, f.teacher, {
          status: 'approved',
          approved_deadline: deadline,
        }),
      { status: 400 },
    )
    assert.deepEqual(row('extension_requests', e.id), before)
  }
  reviewExtension(e.id, f.teacher, { status: 'approved' })
  const approved = row('extension_requests', e.id)
  assert.equal(approved.approved_deadline, body.requested_deadline)
  assert.equal(approved.decided_by, f.teacher.id)
  assert.throws(() => withdrawExtension(e.id, f.student), { status: 409 })
  assert.throws(
    () => reviewExtension(e.id, f.teacher, { status: 'approved' }),
    { status: 409 },
  )
  assert.deepEqual(row('extension_requests', e.id), approved)

  const next = requestExtension(a.id, f.student, {
    ...body,
    requested_deadline: '2099-03-01 00:00:00',
  })
  assert.throws(() => withdrawExtension(next.id, user('student')), {
    status: 404,
  })
  assert.throws(() => withdrawExtension(next.id, f.teacher), { status: 403 })
  withdrawExtension(next.id, f.student)
  assert.equal(row('extension_requests', next.id).status, 'withdrawn')
  assert.throws(() => withdrawExtension(next.id, f.student), { status: 409 })
})

test('teacher services reject wrong roles, foreign owners and archived course writes directly', async () => {
  const {
    createAssignment,
    updateAssignment,
    publishAssignment,
    closeAssignment,
    removeAssignment,
    moveAssignment,
  } = await import('../../../server/src/modules/assignments/assignmentWrites.js')
  const { createGroup, updateGroup, removeGroup } = await import('../../../server/src/modules/courses/groups/courseGroups.js')
  const { saveGroupSnapshot, setGroupSubmitter } = await import('../../../server/src/modules/assignments/groupSnapshots.js')
  const { archiveCourse } = await import('../../../server/src/modules/courses/archive.js')
  const { requestExtension, reviewExtension, withdrawExtension } =
    await import('../../../server/src/shared/business/assignmentDeadlines.js')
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
    for (const operation of operations)
      assert.throws(() => operation(actor), { status: 403 })
    assert.throws(() => archiveCourse(f.course.id, actor), { status: 403 })
  }
  assert.equal(row('assignments', a.id).title, '边界作业')
  assert.equal(row('course_groups', g.id).name, '第 1 组 · 测试小组')
  archiveCourse(f.course.id, f.teacher)
  for (const operation of operations)
    assert.throws(() => operation(f.teacher), { status: 409 })
  assert.throws(() => archiveCourse(f.course.id, f.teacher), { status: 409 })
  assert.throws(() => requestExtension(a.id, f.student, { reason: '归档后' }), {
    status: 409,
  })
  assert.throws(() => withdrawExtension(e.id, f.student), { status: 409 })
})

test('assignment service freezes modes and owns deadline cancellation rollback', async () => {
  const {
    createAssignment,
    updateAssignment,
    publishAssignment,
    closeAssignment,
  } = await import('../../../server/src/modules/assignments/assignmentWrites.js')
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
    assert.deepEqual(
      [row('assignments', a.id), row('extension_requests', e.id)],
      before,
    )
  } finally {
    db.exec('DROP TRIGGER fail_deadline')
  }
  const changed = updateAssignment(a.id, f.teacher, { deadline: null })
  assert.equal(changed.cancelled_extension_count, 1)
  assert.equal(row('extension_requests', e.id).status, 'cancelled')
  assert.throws(
    () => updateAssignment(a.id, f.teacher, { work_mode: 'group' }),
    { status: 400 },
  )
  closeAssignment(a.id, f.teacher)
  assert.throws(
    () => updateAssignment(a.id, f.teacher, { work_mode: 'group' }),
    { status: 400 },
  )
  const draft = createAssignment(f.course.id, f.teacher, {
    assignment_summary: '小组任务说明',
    title: '分组草稿',
    work_mode: 'group',
  })
  assert.throws(() => publishAssignment(draft.id, f.teacher), { status: 400 })
  assert.equal(row('assignments', draft.id).status, 'draft')
  assert.equal(row('assignments', draft.id).groups_locked, 0)
  assert.throws(() => closeAssignment(draft.id, f.teacher), { status: 400 })
})

test('group service validates members and rolls roster replacement back on insert failure', async () => {
  const { createGroup, updateGroup } = await import('../../../server/src/modules/courses/groups/courseGroups.js')
  const { saveGroupSnapshot, setGroupSubmitter } = await import('../../../server/src/modules/assignments/groupSnapshots.js')
  const { publishAssignment } =
    await import('../../../server/src/modules/assignments/assignmentWrites.js')
  const f = await fixture(),
    g = await group(f)
  const inactive = user('student')
  db.prepare(
    'INSERT INTO course_students(course_id,student_id) VALUES(?,?)',
  ).run(f.course.id, inactive.id)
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
    db
      .prepare('SELECT * FROM course_group_members WHERE course_group_id=?')
      .all(g.id)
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
  const a = await assignment(f, { work_mode: 'group', status: 'draft' })
  await lockGroups(f.teacher, f.course.id)
  saveGroupSnapshot(a.id, f.teacher, [g.id])
  const snapshot = db
    .prepare('SELECT * FROM assignment_groups WHERE assignment_id=?')
    .get(a.id)
  assert.throws(() => setGroupSubmitter(snapshot.id, f.teacher, inactive.id), {
    status: 400,
  })
  setGroupSubmitter(snapshot.id, f.teacher, f.student.id)
  publishAssignment(a.id, f.teacher)
  assert.throws(() => saveGroupSnapshot(a.id, f.teacher, [g.id]), { status: 400 })
  db.prepare(
    'DELETE FROM course_students WHERE course_id=? AND student_id=?',
  ).run(f.course.id, f.student.id)
  assert.throws(() => setGroupSubmitter(snapshot.id, f.teacher, f.student.id), {
    status: 400,
  })
})

test('student statistics preserve zero rows, mixed submission counts, course scope and ordering', async () => {
  const { listCourseStudents } =
    await import('../../../server/src/modules/courses/members/queries.js')
  const { BASELINE_SQL } = await import('../../../server/scripts/student-stats-baseline.mjs')
  const { createGroup } = await import('../../../server/src/modules/courses/groups/courseGroups.js')
  const { saveGroupSnapshot } = await import('../../../server/src/modules/assignments/groupSnapshots.js')
  const { publishAssignment } =
    await import('../../../server/src/modules/assignments/assignmentWrites.js')
  const f = await fixture(),
    other = await fixture()
  const member = user('student'),
    zero = user('student')
  for (const actor of [member, zero]) {
    db.prepare(
      'INSERT INTO course_students(course_id,student_id,sort_order) VALUES(?,?,10)',
    ).run(f.course.id, actor.id)
  }
  db.prepare(
    'UPDATE course_students SET sort_order=30 WHERE course_id=? AND student_id=?',
  ).run(f.course.id, f.student.id)
  for (const status of ['returned', 'graded']) {
    const a = await assignment(f)
    db.prepare(
      'INSERT INTO submissions(assignment_id,student_id,status) VALUES(?,?,?)',
    ).run(a.id, f.student.id, status)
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
    const snapshot = db
      .prepare('SELECT id FROM assignment_groups WHERE assignment_id=?')
      .get(a.id)
    if (status)
      db.prepare(
        'INSERT INTO group_submissions(assignment_group_id,status) VALUES(?,?)',
      ).run(snapshot.id, status)
  }
  const foreignAssignment = await assignment(other)
  db.prepare(
    'INSERT INTO course_students(course_id,student_id) VALUES(?,?)',
  ).run(other.course.id, f.student.id)
  db.prepare(
    'INSERT INTO submissions(assignment_id,student_id) VALUES(?,?)',
  ).run(foreignAssignment.id, f.student.id)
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
  assert.deepEqual(
    await call(f.teacher, 'get', `/courses/${f.course.id}/students`),
    actual,
  )
  for (const actor of [f.student, f.outsider]) {
    assert.throws(() => listCourseStudents(f.course.id, actor), {
      status: 403,
    })
  }
  // 保留旧排序的 NULL 回退及空课程行为。
  db.prepare(
    'UPDATE course_students SET sort_order=NULL WHERE course_id=?',
  ).run(f.course.id)
  assert.deepEqual(
    listCourseStudents(f.course.id, f.teacher),
    db.prepare(BASELINE_SQL).all(f.course.id),
  )
  const empty = await call(
    f.teacher,
    'post',
    '/courses',
    { name: '空课程' },
    201,
  )
  assert.deepEqual(listCourseStudents(empty.id, f.teacher), [])
})

test('student formation, batch closing, frozen roster and submitter replacement after departure', async () => {
  const f = await fixture()
  const peer = user('student')
  const left = user('student')
  const other = user('student')
  for (const actor of [peer, left, other]) {
    db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(f.course.id, actor.id)
  }
  const endpoint = '/courses/' + f.course.id + '/group-formation'
  await call(f.student, 'post', endpoint, { action: 'create', name: '自主组' }, 403)
  const opened = await call(f.teacher, 'post', endpoint, { action: 'open', min_size: 2, max_size: 2 })
  assert.equal(opened.open, true)
  assert.equal('deadline' in opened, false)
  const formed = await call(f.student, 'post', endpoint, { action: 'create' })
  const groupId = formed.own[0].id
  assert.equal(formed.own[0].name, '第 1 组')
  const renamed = await call(f.student, 'post', endpoint, { action: 'rename', group_id: groupId, name: '自主组' })
  assert.equal(renamed.own[0].name, '第 1 组 · 自主组')
  const requested = await call(peer, 'post', endpoint, { action: 'request', group_id: groupId })
  await call(other, 'post', endpoint, { action: 'accept', request_id: requested.requests[0].id }, 403)
  await call(f.student, 'post', endpoint, { action: 'accept', request_id: requested.requests[0].id })
  await call(other, 'post', endpoint, { action: 'request', group_id: groupId }, 409)
  await call(f.teacher, 'post', endpoint, { action: 'review' })
  await call(other, 'post', endpoint, { action: 'create', name: '已过期' }, 403)
  await call(f.teacher, 'post', endpoint, { action: 'allocate', member_ids: [left.id, f.student.id], name: '分配组' }, 409)
  const allocated = await call(f.teacher, 'post', endpoint, { action: 'allocate', member_ids: [left.id, other.id], name: '分配组' })
  assert.equal(allocated.own.length, 2)
  assert.equal((await call(f.teacher, 'post', endpoint, { action: 'lock' })).state, 'locked')
  const reopened = await call(f.teacher, 'post', endpoint, { action: 'open' })
  assert.equal(reopened.open, true)
  assert.equal(reopened.min_size, 2)
  assert.equal(reopened.max_size, 2)
  assert.equal((await call(f.student, 'get', endpoint)).open, true)

  const a = await assignment(f, { status: 'draft', work_mode: 'group' })
  await call(f.teacher, 'post', '/assignments/' + a.id + '/groups/snapshot', {}, 409)
  await lockGroups(f.teacher, f.course.id, 2, 2)
  await call(f.teacher, 'post', '/assignments/' + a.id + '/groups/snapshot', { group_ids: [groupId] }, 400)
  await call(f.teacher, 'post', '/assignments/' + a.id + '/groups/snapshot', {})
  assert.equal((await call(f.teacher, 'get', '/assignments/' + a.id + '/groups')).length, 2)
  await call(f.teacher, 'post', '/assignments/' + a.id + '/publish')
  const [before] = await call(f.teacher, 'get', '/assignments/' + a.id + '/groups')
  assert.equal(before.snapshot_leader_id, f.student.id)
  assert.deepEqual(before.published_unassigned, [])
  await call(f.teacher, 'delete', '/courses/' + f.course.id + '/students/' + f.student.id)
  await call(f.student, 'get', '/assignments/' + a.id + '/groups', undefined, 403)
  const [after] = await call(f.teacher, 'get', '/assignments/' + a.id + '/groups')
  assert.equal(after.id, before.id)
  assert.equal(after.members.length, 2)
  assert.equal(after.members.find((member) => member.id === f.student.id).eligible, 0)
  const changeCount = db.prepare('SELECT count(*) AS count FROM assignment_group_submitter_events WHERE group_id=?')
  const beforeChangeCount = changeCount.get(after.id).count
  await call(f.teacher, 'put', '/assignment-groups/' + after.id + '/submitter', {
    submitter_id: peer.id,
  })
  const [updated] = await call(f.teacher, 'get', '/assignments/' + a.id + '/groups')
  assert.equal(updated.submitter_id, peer.id)
  assert.equal('submitter_events' in updated, false)
  assert.equal(changeCount.get(after.id).count, beforeChangeCount)
  assert.deepEqual(updated.members, after.members)
})
