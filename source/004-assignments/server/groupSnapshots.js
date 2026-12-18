import { createHash } from 'node:crypto'
import { db } from '../../_app/server/src/database/db.js'
import { nowText } from '../../_shared/server/shared/base/time.js'
import {
  assignmentAccess,
  courseAccess,
  fail,
  idValue,
  requireRole,
} from '../../_shared/server/shared/business/access.js'
import {
  assignmentGroupMembersForAssignments,
  lockedCourseGroups,
} from '../../_shared/server/shared/business/groupMembers.js'

export function listGroupSnapshots(assignmentId, user) {
  const assignment = assignmentAccess(assignmentId, user)
  const groups = db
    .prepare('SELECT * FROM assignment_groups WHERE assignment_id=? ORDER BY id')
    .all(assignment.id)
  const membersByGroup = new Map(groups.map((group) => [group.id, []]))
  for (const member of db
    .prepare(
      `SELECT m.assignment_group_id,m.student_id id,m.name_snapshot name,m.username_snapshot username,
        EXISTS(SELECT 1 FROM course_students c JOIN users u ON u.id=c.student_id
          WHERE c.course_id=? AND c.student_id=m.student_id AND u.status='active') eligible
        FROM assignment_group_members m WHERE m.assignment_id=? ORDER BY m.rowid`,
    )
    .all(assignment.course_id, assignment.id))
    membersByGroup.get(member.assignment_group_id).push(member)
  let publishedUnassigned = null
  if (user.role === 'teacher' && assignment.groups_unassigned_json) {
    try {
      const parsed = JSON.parse(assignment.groups_unassigned_json)
      if (!Array.isArray(parsed)) throw new Error('快照应为数组')
      publishedUnassigned = parsed
    } catch {
      console.warn(`[groups] 无法读取作业 ${assignment.id} 的未分组快照`)
    }
  }
  const rows = groups.map((group) => ({
    ...group,
    members: membersByGroup.get(group.id),
    locked_at: assignment.groups_locked_at,
    published_unassigned: publishedUnassigned,
  }))
  return user.role === 'teacher'
    ? rows
    : rows.filter((group) => group.members.some((member) => member.id === user.id))
}

export function setGroupSubmitter(groupId, user, submitter) {
  requireRole(user, 'teacher')
  return db.transaction(() => {
    const group = db.prepare('SELECT * FROM assignment_groups WHERE id=?').get(idValue(groupId))
    if (!group) fail(404, '分组不存在')
    const assignment = assignmentAccess(group.assignment_id, user, { groups: true, write: true }),
      submitterId = idValue(submitter, '请选择本组仍在课的成员作为提交人')
    if (
      !db
        .prepare(
          "SELECT 1 FROM assignment_group_members m JOIN course_students cs ON cs.student_id=m.student_id AND cs.course_id=? JOIN users u ON u.id=m.student_id AND u.status='active' WHERE m.assignment_group_id=? AND m.student_id=?",
        )
        .get(assignment.course_id, group.id, submitterId)
    )
      fail(400, '请选择本组仍在课的成员作为提交人')
    if (group.submitter_id !== submitterId) {
      db.prepare('UPDATE assignment_groups SET submitter_id=? WHERE id=?').run(
        submitterId,
        group.id,
      )
    }
    return { message: '提交人已更新' }
  })()
}

export function saveGroupSnapshot(assignmentId, user, selectedGroupIds) {
  requireRole(user, 'teacher')
  return db
    .transaction(() => {
      const assignment = assignmentAccess(assignmentId, user, { groups: true, write: true })
      if (
        assignment.status !== 'draft' ||
        assignment.groups_locked ||
        assignment.work_mode !== 'group'
      )
        fail(400, '仅未发布的分组作业草稿可以配置快照')
      const groups = lockedCourseGroups(assignment.course_id)
      if (selectedGroupIds !== undefined) {
        if (!Array.isArray(selectedGroupIds)) fail(400, '快照必须包含全部课程小组')
        const ids = new Set(selectedGroupIds.map((value) => idValue(value)))
        if (ids.size !== groups.length || groups.some((group) => !ids.has(group.id)))
          fail(400, '快照必须包含全部课程小组')
      }
      replaceGroups(assignment.id, groups)
      return { message: '已恢复课程分组' }
    })
    .immediate()
}

// 草稿名单整份替换时会生成新的自增 ID，旧窗口必须先重新读取名单。
export function checkDraftRoster(assignment, expectedIds) {
  if (expectedIds === undefined) return
  const rows = db
    .prepare('SELECT id FROM assignment_groups WHERE assignment_id=? ORDER BY id')
    .all(assignment.id)
  if (
    assignment.status !== 'draft' ||
    assignment.groups_locked ||
    !Array.isArray(expectedIds) ||
    rows.length !== expectedIds.length ||
    rows.some((row, i) => row.id !== expectedIds[i])
  )
    fail(409, '作业名单或发布状态已变化，请重新打开作业核对后再保存')
}

function signature(groups) {
  return createHash('sha256')
    .update(
      JSON.stringify(
        groups.map((g) => [
          g.id,
          g.name,
          g.leader_id,
          g.members.map((m) => [m.id, m.name, m.username]),
        ]),
      ),
    )
    .digest('hex')
}
export function assignmentRoster(courseId, user) {
  const course = courseAccess(courseId, user, { teacher: true, groups: true })
  const groups = lockedCourseGroups(course.id)
  return { groups, version: signature(groups) }
}

// Called inside the assignment write transaction. Never trust names or account data from a client.
export function writeRoster(assignment, user, body) {
  const custom = body.roster !== undefined
  if (
    assignment.work_mode !== 'group' ||
    assignment.groups_locked ||
    assignment.status !== 'draft'
  ) {
    if (custom) fail(409, '本次作业不能修改分组名单')
    return
  }
  const { groups, version } = assignmentRoster(assignment.course_id, user)
  if (!custom) {
    if (!db.prepare('SELECT 1 FROM assignment_groups WHERE assignment_id=?').get(assignment.id))
      replaceGroups(assignment.id, groups)
    return
  }
  if (body.roster_version !== version) fail(409, '课程分组已变化，请重新打开作业并核对名单')
  if (!Array.isArray(body.roster) || !body.roster.length) fail(400, '至少保留一个小组')
  const available = new Map(groups.flatMap((g) => g.members.map((m) => [m.id, m])))
  const names = new Set()
  const rows = body.roster.map((row) => {
    const name = typeof row?.name === 'string' ? row.name.trim() : ''
    if (!name || name.length > 100 || names.has(name)) fail(400, '请填写不重复的组名，最多 100 字')
    names.add(name)
    if (!Array.isArray(row.member_ids) || !row.member_ids.length) fail(400, '不能保留空小组')
    const members = row.member_ids.map((id) => {
      const member = available.get(id)
      if (!member) fail(400, '名单包含重复或非本课学生')
      available.delete(id)
      return member
    })
    if (!row.member_ids.includes(row.leader_id)) fail(400, '请选择本组成员担任组长')
    const submitter = assignment.group_submit_policy === 'any' ? row.leader_id : row.submitter_id
    if (!row.member_ids.includes(submitter)) fail(400, '提交人须为本组成员')
    return { name, members, leader_id: row.leader_id, submitter_id: submitter }
  })
  if (available.size) fail(400, '名单遗漏了 ' + available.size + ' 名学生')
  replaceGroups(assignment.id, rows)
}
function replaceGroups(assignmentId, groups) {
  if (
    db
      .prepare(
        'SELECT 1 FROM group_submissions s JOIN assignment_groups g ON g.id=s.assignment_group_id WHERE g.assignment_id=?',
      )
      .get(assignmentId)
  )
    fail(409, '已有提交，不能修改名单')
  db.prepare('DELETE FROM assignment_groups WHERE assignment_id=?').run(assignmentId)
  const insertGroup = db.prepare(
    'INSERT INTO assignment_groups(assignment_id,name,submitter_id,created_at,source_group_id,snapshot_leader_id) VALUES(?,?,?,?,?,?)',
  )
  const insertMember = db.prepare(
    'INSERT INTO assignment_group_members(assignment_group_id,assignment_id,student_id,username_snapshot,name_snapshot) VALUES(?,?,?,?,?)',
  )
  const at = nowText()
  for (const group of groups) {
    const id = insertGroup.run(
      assignmentId,
      group.name,
      group.submitter_id ?? group.leader_id,
      at,
      group.id ?? null,
      group.leader_id,
    ).lastInsertRowid
    for (const m of group.members) insertMember.run(id, assignmentId, m.id, m.username, m.name)
  }
}

export function validatePublishSnapshot(assignment) {
  const current = lockedCourseGroups(assignment.course_id)
  const records = db
    .prepare('SELECT * FROM assignment_groups WHERE assignment_id=?')
    .all(assignment.id)
  const membersByGroup = new Map(records.map((group) => [group.id, new Set()]))
  for (const member of assignmentGroupMembersForAssignments([assignment.id]))
    membersByGroup.get(member.assignment_group_id).add(member.student_id)
  if (records.every((g) => g.source_group_id == null)) {
    const remaining = new Set(current.flatMap((g) => g.members.map((m) => m.id)))
    for (const g of records) {
      const ids = membersByGroup.get(g.id)
      if (!ids.has(g.snapshot_leader_id)) fail(400, '组长须为本组成员')
      for (const id of ids) if (!remaining.delete(id)) fail(409, '分组成员重复或已离课，请核对名单')
    }
    if (remaining.size) fail(409, '有学生未分组，请核对作业名单')
    return
  }
  const bySource = new Map(records.map((group) => [group.source_group_id, group]))
  const differs = current.some((group) => {
    const snapshot = bySource.get(group.id)
    if (
      !snapshot ||
      snapshot.name !== group.name ||
      snapshot.snapshot_leader_id !== group.leader_id
    )
      return true
    const members = membersByGroup.get(snapshot.id)
    return (
      members.size !== group.members.length ||
      group.members.some((member) => !members.has(member.id))
    )
  })
  if (records.length !== current.length || differs) fail(409, '课程分组已变化，请打开作业核对名单')
}
