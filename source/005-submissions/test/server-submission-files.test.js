import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import fs from 'node:fs'

import os from 'node:os'

import path from 'node:path'

import bcrypt from 'bcryptjs'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-submission-policy-'))

process.env.DATA_DIR = dataDir

process.env.UPLOAD_DIR = path.join(dataDir, 'uploads')

fs.mkdirSync(process.env.UPLOAD_DIR, { recursive: true })

const { db } = await import('../../_app/server/src/database/db.js')

const { saveSubmission } =
  await import('../../_shared/server/shared/business/submissions/submissionSave.js')
const { receipts } =
  await import('../../_shared/server/shared/business/submissions/submissionQueries.js')

after(() => {
  db.close()
  fs.rmSync(dataDir, { recursive: true, force: true })
})

function createAssignment(deadline) {
  const teacher = db.prepare("SELECT id FROM users WHERE username='teacher'").get()
  const studentId = Number(
    db
      .prepare(
        `INSERT INTO users(username,password_hash,name,role)
    VALUES(?,?,?,'student')`,
      )
      .run(`student-${Date.now()}-${Math.random()}`, bcrypt.hashSync('123456', 4), '张三')
      .lastInsertRowid,
  )
  const courseId = Number(
    db
      .prepare("INSERT INTO courses(name,teacher_id,invite_code) VALUES('提交测试',?,?)")
      .run(teacher.id, Math.random().toString(36).slice(2, 8)).lastInsertRowid,
  )
  db.prepare('INSERT INTO course_students(course_id,student_id,sort_order) VALUES(?,?,1)').run(
    courseId,
    studentId,
  )
  const assignmentId = Number(
    db
      .prepare(
        `INSERT INTO assignments(course_id,title,type,deadline,status)
    VALUES(?,'文件作业','document',?,'published')`,
      )
      .run(courseId, deadline).lastInsertRowid,
  )
  return {
    studentId,
    assignment: db.prepare('SELECT * FROM assignments WHERE id=?').get(assignmentId),
  }
}

const { clientFileName: fileNameFor, normalizeSubmissionFileName } =
  await import('../../_shared/server/shared/files/fileRules.js')

test('一张损坏的回执保留编号，其余回执仍能读取', () => {
  const { studentId, assignment } = createAssignment('2099-01-01 00:00:00')
  const sourceFile = { originalname: '作业.zip', size: 123 }
  const first = saveSubmission({ assignment, studentId, sourceFile })
  db.prepare('UPDATE assignments SET allow_resubmit_count=1 WHERE id=?').run(assignment.id)
  const latest = saveSubmission({ assignment, studentId, sourceFile, baseVersion: 1 })
  db.prepare('UPDATE submission_receipts SET snapshot_json=? WHERE receipt_no=?').run(
    '{',
    first.receipt_no,
  )
  const [valid, damaged] = receipts(first.id)
  assert.equal(valid.receipt_no, latest.receipt_no)
  assert.equal(valid.snapshot.submit_count, 2)
  assert.equal(damaged.receipt_no, first.receipt_no)
  assert.equal(damaged.snapshot, null)
})

test('分组作业按快照组号和组名命名，未命名时只使用组号', () => {
  for (const [groupName, filename] of [
    ['第 1 组 · 场地设计', '第1组.场地设计.zip'],
    ['第 2 组', '第2组.zip'],
    ['旧版组名', '第2组.旧版组名.zip'],
    ['', '第2组.zip'],
  ]) {
    const { studentId, assignment } = createAssignment('2099-01-01 00:00:00')
    db.prepare("UPDATE assignments SET work_mode='group' WHERE id=?").run(assignment.id)
    const insertGroup = db.prepare(
      'INSERT INTO assignment_groups(assignment_id,name,submitter_id,created_at) VALUES(?,?,?,?)',
    )
    insertGroup.run(assignment.id, '另一个组', null, '2026-01-01 00:00:00')
    const groupId = insertGroup.run(
      assignment.id,
      groupName,
      studentId,
      '2026-01-01 00:00:00',
    ).lastInsertRowid
    db.prepare(
      'INSERT INTO assignment_group_members(assignment_group_id,assignment_id,student_id) VALUES(?,?,?)',
    ).run(groupId, assignment.id, studentId)
    const result = saveSubmission({
      assignment,
      studentId,
      sourceFile: { originalname: '原始文件.zip', size: 123 },
      content: '',
    })
    assert.equal(result.file_name, filename)
  }
})

test('个人作业的文件名由姓名和学号组成，提交仍记录迟交状态', () => {
  for (const [deadline, isLate] of [
    ['2099-01-01 00:00:00', 0],
    ['2020-01-01 00:00:00', 1],
  ]) {
    const { studentId, assignment } = createAssignment(deadline)
    const username = db.prepare('SELECT username FROM users WHERE id=?').get(studentId).username
    const result = saveSubmission({
      assignment,
      studentId,
      sourceFile: { path: 'internal-safe-path', originalname: '我的最终版本.ZIP', size: 123 },
      content: '',
    })
    assert.equal(result.file_name, '张三_' + username + '.zip')
    assert.doesNotMatch(result.file_name, /_(?:准时|迟交)\./)
    assert.equal(result.status, 'submitted')
    assert.equal(result.is_late, isLate)
    const receipt = db
      .prepare('SELECT snapshot_json FROM submission_receipts WHERE receipt_no=?')
      .get(result.receipt_no)
    const snapshot = JSON.parse(receipt.snapshot_json)
    assert.equal(snapshot.file_type, 'zip')
    assert.equal(snapshot.file_size, 123)
  }
})

test('个人作业文件名只保留姓名、学号和扩展名', () => {
  const row = { name: '学生甲', username: '20245128' }
  const source = {
    file_name: '旧版_迟交.dwg',
    submitted_at: '2026-10-17 12:34:56',
    is_late: 1,
  }

  assert.equal(fileNameFor(row, source), '学生甲_20245128.dwg')
  assert.equal(
    fileNameFor(
      { ...row, kind: 'group' },
      { ...source, file_name: '设计组_20245128_10-17-12-34_迟交.dwg' },
    ),
    '设计组_20245128_10-17-12-34.dwg',
    '小组历史文件保留实际提交人学号，只移除旧版迟交后缀',
  )
  assert.equal(normalizeSubmissionFileName('学生甲_20245128_迟交.dwg'), '学生甲_20245128.dwg')
  assert.equal(normalizeSubmissionFileName('学生甲_20245128_准时.zip'), '学生甲_20245128.zip')
})
