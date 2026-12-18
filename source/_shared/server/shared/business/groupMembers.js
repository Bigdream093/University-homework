import { db } from '../../../../_app/server/src/database/db.js'
import { placeholders } from '../../../../_app/server/src/database/sql.js'
import { fail } from './access.js'

const memberColumns = 'student_id,username_snapshot username,name_snapshot name'

export function assignmentGroupMembers(groupId, { ordered = false } = {}) {
  const orderBy = ordered ? ' ORDER BY student_id' : ''
  return db
    .prepare(
      `SELECT ${memberColumns} FROM assignment_group_members WHERE assignment_group_id=?${orderBy}`,
    )
    .all(groupId)
}

export function assignmentGroupMembersForGroups(groupIds) {
  if (!groupIds.length) return []
  return db
    .prepare(
      `SELECT assignment_group_id,${memberColumns} FROM assignment_group_members WHERE assignment_group_id IN (${placeholders(groupIds)}) ORDER BY student_id`,
    )
    .all(...groupIds)
}

export function assignmentGroupMembersForAssignments(assignmentIds) {
  if (!assignmentIds.length) return []
  return db
    .prepare(
      `SELECT assignment_group_id,${memberColumns} FROM assignment_group_members WHERE assignment_id IN (${placeholders(assignmentIds)}) ORDER BY student_id`,
    )
    .all(...assignmentIds)
}

export function courseGroupsWithMembers(courseId) {
  const groups = db
    .prepare('SELECT * FROM course_groups WHERE course_id=? ORDER BY id')
    .all(courseId)
  const membersByGroup = new Map(groups.map((group) => [group.id, []]))
  for (const member of db
    .prepare(
      'SELECT m.course_group_id,u.id,u.username,u.name FROM course_group_members m JOIN users u ON u.id=m.student_id WHERE m.course_id=? ORDER BY m.course_group_id,u.id',
    )
    .all(courseId))
    membersByGroup.get(member.course_group_id).push({
      id: member.id,
      username: member.username,
      name: member.name,
    })
  return groups.map((group) => ({ ...group, members: membersByGroup.get(group.id) }))
}

export function studentGroupActionCounts(studentId, courseId = null) {
  const scope = courseId == null ? '' : 'AND c.id=@courseId'
  const rows = db
    .prepare(
      `SELECT c.id AS course_id, count(*) AS pending_count
      FROM course_students cs JOIN courses c ON c.id=cs.course_id
      JOIN group_formation gf ON gf.course_id=c.id AND gf.state='open'
      JOIN course_groups g ON g.course_id=c.id
      JOIN group_join_requests r ON r.group_id=g.id
      WHERE cs.student_id=@studentId AND c.group_enabled=1 AND c.status='active' ${scope}
        AND ((r.kind='invite' AND r.student_id=@studentId)
          OR (r.kind='request' AND g.leader_id=@studentId))
      GROUP BY c.id`,
    )
    .all({ studentId, courseId })
  return new Map(rows.map(({ course_id, pending_count }) => [course_id, pending_count]))
}

export function courseGroupingIssue(groups, active, rules) {
  if (!active.size) return '课程没有有效在课的学生。'
  const assigned = new Set()
  for (const group of groups) {
    for (const member of group.members) {
      if (!active.has(member.id) || assigned.has(member.id))
        return '请先移除「' + group.name + '」中无效或重复的成员。'
      assigned.add(member.id)
    }
  }
  const missing = active.size - assigned.size
  if (missing) return '还有 ' + missing + ' 人未分组。'
  for (const group of groups) {
    const size = group.members.length
    if (size < rules.min_size || size > rules.max_size)
      return '请先调整「' + group.name + '」的人数。'
    if (!group.members.some((member) => member.id === group.leader_id))
      return '请先为「' + group.name + '」指定有效组长。'
  }
  return ''
}

export function lockedCourseGroups(courseId) {
  const rules = db
    .prepare('SELECT min_size,max_size,state FROM group_formation WHERE course_id=?')
    .get(courseId)
  if (rules?.state !== 'locked') fail(409, '请先完成并锁定课程分组')
  const active = new Set(
    db
      .prepare(
        "SELECT cs.student_id id FROM course_students cs JOIN users u ON u.id=cs.student_id WHERE cs.course_id=? AND u.role='student' AND u.status='active'",
      )
      .all(courseId)
      .map(({ id }) => id),
  )
  const groups = courseGroupsWithMembers(courseId)
  const issue = courseGroupingIssue(groups, active, rules)
  if (issue) fail(409, issue)
  return groups
}
