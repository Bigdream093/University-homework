import { db } from '../../_app/server/src/database/db.js'
import { nowText } from '../../_shared/server/shared/base/time.js'
import {
  assignmentAccess,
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
    const assignment = assignmentAccess(group.assignment_id, user, { write: true }),
      submitterId = idValue(submitter, '提交人必须是当前在课的快照成员')
    if (
      !db
        .prepare(
          "SELECT 1 FROM assignment_group_members m JOIN course_students cs ON cs.student_id=m.student_id AND cs.course_id=? JOIN users u ON u.id=m.student_id AND u.status='active' WHERE m.assignment_group_id=? AND m.student_id=?",
        )
        .get(assignment.course_id, group.id, submitterId)
    )
      fail(400, '提交人必须是当前在课的快照成员')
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
      const assignment = assignmentAccess(assignmentId, user, { write: true })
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
      db.prepare('DELETE FROM assignment_groups WHERE assignment_id=?').run(assignment.id)
      const insertGroup = db.prepare(
        'INSERT INTO assignment_groups(assignment_id,name,submitter_id,created_at,source_group_id,snapshot_leader_id) VALUES(?,?,?,?,?,?)',
      )
      const insertMember = db.prepare(
        'INSERT INTO assignment_group_members(assignment_group_id,assignment_id,student_id,username_snapshot,name_snapshot) VALUES(?,?,?,?,?)',
      )
      const createdAt = nowText()
      for (const group of groups) {
        const snapshotId = insertGroup.run(
          assignment.id,
          group.name,
          group.leader_id,
          createdAt,
          group.id,
          group.leader_id,
        ).lastInsertRowid
        for (const member of group.members)
          insertMember.run(snapshotId, assignment.id, member.id, member.username, member.name)
      }
      return { message: '已保存全班成员快照' }
    })
    .immediate()
}

export function validatePublishSnapshot(assignment) {
  const current = lockedCourseGroups(assignment.course_id)
  const records = db
    .prepare('SELECT * FROM assignment_groups WHERE assignment_id=?')
    .all(assignment.id)
  const membersByGroup = new Map(records.map((group) => [group.id, new Set()]))
  for (const member of assignmentGroupMembersForAssignments([assignment.id]))
    membersByGroup.get(member.assignment_group_id).add(member.student_id)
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
  if (records.length !== current.length || differs)
    fail(409, '课程分组与草稿快照不一致，请重新生成全班成员快照')
}
