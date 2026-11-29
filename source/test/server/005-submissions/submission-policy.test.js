import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import bcrypt from 'bcryptjs'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mohen-submission-policy-'))
process.env.DATA_DIR = dataDir
process.env.UPLOAD_DIR = path.join(dataDir, 'uploads')
fs.mkdirSync(process.env.UPLOAD_DIR, { recursive: true })

const { db } = await import('../../../server/src/database/db.js')
const { saveSubmission } = await import('../../../server/src/shared/business/submissions/submissionSave.js')
const { saveGradeConfig } = await import('../../../server/src/modules/grading/summaryService.js')

after(() => {
  db.close()
  fs.rmSync(dataDir, { recursive: true, force: true })
})

test('更换或取消期末作业时按本次选择校验权重，非法权重不改写设置', () => {
  const { assignment } = createAssignment('2099-01-01 00:00:00')
  const course = db.prepare('SELECT * FROM courses WHERE id=?').get(assignment.course_id)
  db.prepare('UPDATE assignments SET grade_weight=40 WHERE id=?').run(assignment.id)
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
    final_assignment_id: assignment.id,
    weights: [
      { assignment_id: assignment.id, grade_weight: 0 },
      { assignment_id: oldFinalId, grade_weight: 40 },
    ],
  })
  assert.equal(
    db.prepare('SELECT is_final FROM assignments WHERE id=?').get(assignment.id).is_final,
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
        weights: [{ assignment_id: assignment.id, grade_weight: 39 }],
      }),
    /必须等于平时占比/,
  )
  assert.equal(
    db.prepare('SELECT is_final FROM assignments WHERE id=?').get(assignment.id).is_final,
    1,
  )
  saveGradeConfig(course, {
    ...config,
    final_assignment_id: null,
    weights: [
      { assignment_id: assignment.id, grade_weight: 20 },
      { assignment_id: oldFinalId, grade_weight: 20 },
    ],
  })
  assert.equal(
    db.prepare('SELECT count(*) n FROM assignments WHERE course_id=? AND is_final=1').get(course.id)
      .n,
    0,
  )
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
      assignment.id, groupName, studentId, '2026-01-01 00:00:00',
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
