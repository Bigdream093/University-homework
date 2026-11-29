import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import jwt from 'jsonwebtoken'

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mohen-redundancy-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  TZ: 'Asia/Shanghai',
  JWT_SECRET: 'isolated-redundancy-regression-only',
  DATA_DIR: directory,
  UPLOAD_DIR: path.join(directory, 'uploads'),
})
const { app } = await import('../../../server/src/server.js')
const { db } = await import('../../../server/src/database/db.js')
const { courseSummary, previewCourseGrades } = await import(
  '../../../server/src/modules/grading/summaryService.js'
)
const { computeScores, previewGradeSettings } = await import(
  '../../../server/src/shared/business/gradeRules.js'
)

after(() => {
  db.close()
  assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()))
  assert(path.basename(directory).startsWith('mohen-redundancy-'))
  fs.rmSync(directory, { recursive: true, force: true })
})

let sequence = 0
const originalDeadline = '2099-01-01 12:00:00'
const extendedDeadline = '2099-01-02 12:00:00'
function fixture({ group = false, status, policy = 'designated', assigned = true } = {}) {
  const suffix = ++sequence
  const students = ['甲', '乙'].map((name, index) => {
    const username = `redundancy-${suffix}-${index}`
    const id = Number(
      db.prepare(
        "INSERT INTO users(username,password_hash,name,role) VALUES(?,'unused',?,'student')",
      ).run(username, name).lastInsertRowid,
    )
    return { id, username, name }
  })
  const teacherId = db.prepare("SELECT id FROM users WHERE username='teacher'").get().id
  const courseId = Number(
    db.prepare('INSERT INTO courses(name,teacher_id,invite_code) VALUES(?,?,?)')
      .run(`精简回归 ${suffix}`, teacherId, `R${suffix}`).lastInsertRowid,
  )
  for (const student of students)
    db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)')
      .run(courseId, student.id)
  const assignmentId = Number(
    db.prepare(
      "INSERT INTO assignments(course_id,title,type,status,work_mode,group_submit_policy,deadline,grade_weight) VALUES(?,'回归作业','online','published',?,?,?,20)",
    ).run(courseId, group ? 'group' : 'individual', policy, originalDeadline).lastInsertRowid,
  )
  let groupId
  if (group) {
    groupId = Number(
      db.prepare(
        "INSERT INTO assignment_groups(assignment_id,name,submitter_id,created_at) VALUES(?,'回归组',?,datetime('now'))",
      ).run(assignmentId, students[0].id).lastInsertRowid,
    )
    for (const student of students.slice(0, assigned ? 2 : 1))
      db.prepare(
        'INSERT INTO assignment_group_members(assignment_group_id,assignment_id,student_id,username_snapshot,name_snapshot) VALUES(?,?,?,?,?)',
      ).run(groupId, assignmentId, student.id, student.username, student.name)
  }
  if (status) {
    if (group)
      db.prepare(
        "INSERT INTO group_submissions(assignment_group_id,status,submit_count,resubmit_count,score,comment,submitted_by) VALUES(?,?,1,1,80,'内部评语',?)",
      ).run(groupId, status, students[0].id)
    else
      db.prepare(
        "INSERT INTO submissions(assignment_id,student_id,status,submit_count,resubmit_count,score,comment) VALUES(?,?,?,1,1,80,'内部评语')",
      ).run(assignmentId, students[0].id, status)
  }
  const tokenFor = (student) => jwt.sign(
    { id: student.id, role: 'student', auth_version: 0 }, process.env.JWT_SECRET,
  )
  return {
    students, assignmentId, groupId,
    course: db.prepare('SELECT * FROM courses WHERE id=?').get(courseId),
    get: (endpoint, student = students[0]) => request(app)
      .get(`/api/assignments/${assignmentId}/${endpoint}`)
      .set('Authorization', `Bearer ${tokenFor(student)}`),
  }
}

function countReads(t, pattern) {
  const reads = []
  const prepare = db.prepare.bind(db)
  t.mock.method(db, 'prepare', (sql, ...args) => {
    const statement = prepare(sql, ...args)
    if (pattern.test(sql)) {
      const get = statement.get.bind(statement)
      statement.get = (...params) => {
        reads.push(sql)
        return get(...params)
      }
    }
    return statement
  })
  return { reads }
}

for (const group of [false, true]) {
  for (const [status, canSubmit] of [[undefined, true], ['submitted', false], ['returned', true], ['graded', false]]) {
    test(`student-page reads ${group ? 'group' : 'individual'} submission once: ${status || 'missing'}`, async (t) => {
      const f = fixture({ group, status })
      const counter = countReads(t, /^SELECT \* FROM (?:submissions WHERE assignment_id=|group_submissions WHERE assignment_group_id=)/)
      const { body } = await f.get('student-page').expect(200)
      assert.equal(counter.reads.length, 1)
      assert.equal(body.context.can_submit, canSubmit)
      assert.equal(body.context.effective_deadline, originalDeadline)
      if (status) {
        assert.equal(body.submission.status, status)
        assert.equal(body.submission.comment, '内部评语')
        for (const key of ['score', 'graded_at', 'file_url'])
          assert.equal(key in body.submission, false)
      } else assert.equal(body.submission, null)
    })
  }
}

for (const [policy, canSubmit] of [['designated', false], ['any', true]]) {
  test(`submission-policy reads the approved group deadline once: ${policy}`, async (t) => {
    const f = fixture({ group: true, policy })
    db.prepare(
      "INSERT INTO extension_requests(assignment_id,assignment_group_id,requester_id,reason,requested_deadline,approved_deadline,status,created_at) VALUES(?,?,?,'延期',?,?,'approved',datetime('now'))",
    ).run(f.assignmentId, f.groupId, f.students[0].id, extendedDeadline, extendedDeadline)
    const counter = countReads(t, /SELECT \* FROM extension_requests/)
    const { body } = await f.get('submission-policy', f.students[1]).expect(200)
    assert.equal(counter.reads.length, 1)
    assert.equal(body.effective_deadline, extendedDeadline)
    assert.equal(body.can_submit, canSubmit)
    assert.equal(body.is_late, false)
    assert.deepEqual(Object.keys(body).sort(), ['can_submit', 'effective_deadline', 'is_late', 'server_now'])
  })
}

test('submission-policy and student-page avoid unavailable-subject reads', async (t) => {
  const f = fixture({ group: true, assigned: false })
  const counter = countReads(t, /SELECT \* FROM (?:extension_requests|group_submissions)/)
  const { body: page } = await f.get('student-page', f.students[1]).expect(200)
  const { body: policy } = await f.get('submission-policy', f.students[1]).expect(200)
  assert.equal(counter.reads.length, 0)
  assert.equal(page.submission, null)
  assert.equal(page.context.can_submit, false)
  assert.equal(policy.can_submit, false)
  assert.equal(policy.effective_deadline, null)
  assert.equal(policy.is_late, false)
})

test('submission-policy does not query extensions when the original deadline is absent', async (t) => {
  const f = fixture()
  db.prepare('UPDATE assignments SET deadline=NULL WHERE id=?').run(f.assignmentId)
  const counter = countReads(t, /SELECT \* FROM extension_requests/)
  const { body } = await f.get('submission-policy').expect(200)
  assert.equal(counter.reads.length, 0)
  assert.equal(body.effective_deadline, null)
  assert.equal(body.is_late, false)
  assert.equal(body.can_submit, true)
})

test('grade preview matches final rules without computing discarded saved-config scores', (t) => {
  const f = fixture({ group: true, policy: 'any', status: 'graded' })
  const individualId = Number(db.prepare(
    "INSERT INTO assignments(course_id,title,type,status,total_score,grade_weight) VALUES(?,'个人作业','online','published',100,20)",
  ).run(f.course.id).lastInsertRowid)
  db.prepare(
    "INSERT INTO submissions(assignment_id,student_id,status,submit_count,score) VALUES(?,?,'graded',1,70)",
  ).run(individualId, f.students[0].id)
  const saved = courseSummary(f.course, { includePreviews: false })
  assert(saved.students.every((student) => student.scores && student.cells))
  const dataBefore = db.serialize()
  const prepare = db.prepare.bind(db)
  let actualConversions = 0
  const counted = (score, increment) => ({ valueOf: () => { increment(); return score } })
  t.mock.method(db, 'prepare', (sql, ...args) => {
    const statement = prepare(sql, ...args)
    if (sql.includes('FROM submissions s JOIN assignments') || sql.includes('FROM group_submissions gs JOIN assignment_groups')) {
      const all = statement.all.bind(statement)
      statement.all = (...params) => all(...params).map((row) => ({
        ...row,
        score: row.score === null ? null : counted(row.score, () => actualConversions++),
      }))
    }
    return statement
  })
  for (const absentMode of ['zero', 'skip_ungraded']) {
    const body = {
      daily_ratio: 60, final_assignment_id: f.assignmentId, grade_absent_mode: absentMode,
      weights: [{ assignment_id: individualId, grade_weight: 60 }, { assignment_id: f.assignmentId, grade_weight: 0 }],
    }
    const configured = previewGradeSettings(saved.assignments, body)
    let expectedConversions = 0
    const expected = saved.students.map((student) => ({
      id: student.id,
      scores: computeScores(Object.fromEntries(Object.entries(student.cells).map(([id, cell]) => [id, {
        ...cell,
        score: cell.score == null ? cell.score : counted(cell.score, () => expectedConversions++),
      }])), configured.assignments, configured.config),
    }))
    actualConversions = 0
    const preview = previewCourseGrades(f.course, body)
    assert.deepEqual(preview.students, expected)
    assert.equal(preview.weights_match, true)
    assert(expectedConversions > 0)
    assert.equal(actualConversions, expectedConversions, 'only final-config score inputs should be evaluated')
  }
  assert.deepEqual(db.serialize(), dataBefore, 'preview must not modify persisted data')
})
