import { db } from '../../_app/server/src/database/db.js'
import { LIMITS } from '../../_shared/server/shared/base/limits.js'
import {
  courseAccess,
  fail,
  idValue,
  textValue,
  requireRole,
} from '../../_shared/server/shared/business/access.js'
import { courseGroupsWithMembers } from '../../_shared/server/shared/business/groupMembers.js'
import { nowText } from '../../_shared/server/shared/base/time.js'

export function groupTitle(courseId, label, existing = null) {
  const groupLabel = textValue(label ?? existing?.group_label, '组名', LIMITS.groupName, false)
  const number =
    existing?.group_number ??
    db
      .prepare('SELECT COALESCE(MAX(group_number),0)+1 number FROM course_groups WHERE course_id=?')
      .get(courseId).number
  if (
    groupLabel &&
    db
      .prepare('SELECT 1 FROM course_groups WHERE course_id=? AND group_label=? AND id<>?')
      .get(courseId, groupLabel, existing?.id ?? 0)
  )
    fail(409, '组名重复')
  return {
    number,
    label: groupLabel,
    name: `第 ${number} 组${groupLabel ? ' · ' + groupLabel : ''}`,
  }
}

function resolveMembers(ids, courseId, except = 0) {
  if (!Array.isArray(ids) || !ids.length) fail(400, '请选择组成员')
  const result = [...new Set(ids.map((value) => idValue(value, '成员必须是课程中的有效学生')))]
  for (const id of result) {
    if (
      !db
        .prepare(
          "SELECT 1 FROM course_students cs JOIN users u ON u.id=cs.student_id WHERE cs.course_id=? AND cs.student_id=? AND u.role='student' AND u.status='active'",
        )
        .get(courseId, id)
    )
      fail(400, '成员必须是课程中的有效学生')
    if (
      db
        .prepare(
          'SELECT 1 FROM course_group_members WHERE course_id=? AND student_id=? AND course_group_id<>?',
        )
        .get(courseId, id, except)
    )
      fail(409, '学生已在其他小组')
  }
  return result
}
function saveGroup(courseId, user, body, id) {
  const existing = id ? db.prepare('SELECT * FROM course_groups WHERE id=?').get(id) : null
  if (id && !existing) fail(404, '小组不存在')
  const course = courseAccess(existing?.course_id || courseId, user, {
      write: true,
      teacher: true,
    }),
    memberIds = resolveMembers(body.member_ids, course.id, id || 0),
    leader = idValue(body.leader_id, '组长必须是本组成员')
  if (!memberIds.includes(leader)) fail(400, '组长必须是本组成员')
  const limit = db
    .prepare('SELECT max_size,state FROM group_formation WHERE course_id=?')
    .get(course.id)
  if (limit && memberIds.length > limit.max_size) fail(409, '超过小组人数上限')
  const reason = textValue(body.reason, '调整原因', LIMITS.plainText, limit?.state === 'locked')
  const before = existing
    ? {
        name: existing.name,
        leader_id: existing.leader_id,
        member_ids: db
          .prepare('SELECT student_id FROM course_group_members WHERE course_group_id=?')
          .all(id)
          .map((row) => row.student_id),
      }
    : null
  const { number, label, name } = groupTitle(course.id, body.name, existing)
  if (id) {
    db.prepare(
      'UPDATE course_groups SET name=?,group_number=?,group_label=?,leader_id=? WHERE id=?',
    ).run(name, number, label, leader, id)
    db.prepare('DELETE FROM course_group_members WHERE course_group_id=?').run(id)
  } else
    id = db
      .prepare(
        'INSERT INTO course_groups(course_id,name,leader_id,created_at,group_number,group_label) VALUES(?,?,?,?,?,?)',
      )
      .run(course.id, name, leader, nowText(), number, label).lastInsertRowid
  for (const student of memberIds)
    db.prepare(
      'INSERT INTO course_group_members(course_group_id,course_id,student_id) VALUES(?,?,?)',
    ).run(id, course.id, student)
  db.prepare(
    `DELETE FROM group_join_requests WHERE group_id IN
    (SELECT id FROM course_groups WHERE course_id=?)
    AND student_id IN (SELECT student_id FROM course_group_members WHERE course_group_id=?)`,
  ).run(course.id, id)
  db.prepare(
    'INSERT INTO group_formation_events(course_id,actor_id,action,detail,created_at) VALUES(?,?,?,?,?)',
  ).run(
    course.id,
    user.id,
    'save_group',
    JSON.stringify({ id, before, name, leader_id: leader, member_ids: memberIds, reason }),
    nowText(),
  )
  return { id }
}

export function createGroup(courseId, user, body) {
  requireRole(user, 'teacher')
  return db.transaction(() => saveGroup(courseId, user, body)).immediate()
}

export function updateGroup(groupId, user, body) {
  requireRole(user, 'teacher')
  return db.transaction(() => saveGroup(groupId, user, body, idValue(groupId)))()
}

export function listCourseGroups(courseId, user) {
  const course = courseAccess(courseId, user)
  const result = courseGroupsWithMembers(course.id)
  return user.role === 'teacher'
    ? result
    : result.filter((group) => group.members.some((member) => member.id === user.id))
}

export function removeGroup(groupId, user, changeReason) {
  requireRole(user, 'teacher')
  return db.transaction(() => {
    const group = db.prepare('SELECT * FROM course_groups WHERE id=?').get(idValue(groupId))
    if (!group) fail(404, '小组不存在')
    courseAccess(group.course_id, user, { write: true })
    const locked = Boolean(
      db
        .prepare("SELECT 1 FROM group_formation WHERE course_id=? AND state='locked'")
        .get(group.course_id),
    )
    const reason = textValue(changeReason, '调整原因', LIMITS.plainText, locked)
    const members = db
      .prepare('SELECT student_id FROM course_group_members WHERE course_group_id=?')
      .all(group.id)
    db.prepare(
      'INSERT INTO group_formation_events(course_id,actor_id,action,detail,created_at) VALUES(?,?,?,?,?)',
    ).run(
      group.course_id,
      user.id,
      'delete_group',
      JSON.stringify({ group, members, reason }),
      nowText(),
    )
    db.prepare('DELETE FROM course_groups WHERE id=?').run(group.id)
    return { message: '课程小组已删除，已发布作业快照不受影响' }
  })()
}
