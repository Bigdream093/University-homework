import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import request from 'supertest'

import jwt from 'jsonwebtoken'

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-redundancy-'))

Object.assign(process.env, {
  NODE_ENV: 'test',
  TZ: 'Asia/Shanghai',
  JWT_SECRET: 'isolated-redundancy-regression-only',
  DATA_DIR: directory,
  UPLOAD_DIR: path.join(directory, 'uploads'),
})

const { app } = await import('../../../_app/server/src/server.js')

const { db } = await import('../../../_app/server/src/database/db.js')

const { courseSummary, previewCourseGrades } =
  await import('../../../007-summary/server/summaryService.js')

const { computeScores, previewGradeSettings } =
  await import('../../server/shared/business/gradeRules.js')

after(() => {
  db.close()
  assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()))
  assert(path.basename(directory).startsWith('course-assistant-redundancy-'))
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
      db
        .prepare(
          "INSERT INTO users(username,password_hash,name,role) VALUES(?,'unused',?,'student')",
        )
        .run(username, name).lastInsertRowid,
    )
    return { id, username, name }
  })
  const teacherId = db.prepare("SELECT id FROM users WHERE username='teacher'").get().id
  const courseId = Number(
    db
      .prepare('INSERT INTO courses(name,teacher_id,invite_code) VALUES(?,?,?)')
      .run(`精简回归 ${suffix}`, teacherId, `R${suffix}`).lastInsertRowid,
  )
  for (const student of students)
    db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(
      courseId,
      student.id,
    )
  const assignmentId = Number(
    db
      .prepare(
        "INSERT INTO assignments(course_id,title,type,status,work_mode,group_submit_policy,deadline,grade_weight) VALUES(?,'回归作业','online','published',?,?,?,20)",
      )
      .run(courseId, group ? 'group' : 'individual', policy, originalDeadline).lastInsertRowid,
  )
  let groupId
  if (group) {
    groupId = Number(
      db
        .prepare(
          "INSERT INTO assignment_groups(assignment_id,name,submitter_id,created_at) VALUES(?,'回归组',?,datetime('now'))",
        )
        .run(assignmentId, students[0].id).lastInsertRowid,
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
  const tokenFor = (student) =>
    jwt.sign({ id: student.id, role: 'student', auth_version: 0 }, process.env.JWT_SECRET)
  return {
    students,
    assignmentId,
    groupId,
    course: db.prepare('SELECT * FROM courses WHERE id=?').get(courseId),
    get: (endpoint, student = students[0]) =>
      request(app)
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

export {
  test,
  after,
  assert,
  fs,
  os,
  path,
  request,
  jwt,
  directory,
  app,
  db,
  courseSummary,
  previewCourseGrades,
  computeScores,
  previewGradeSettings,
  sequence,
  originalDeadline,
  extendedDeadline,
  fixture,
  countReads,
}
