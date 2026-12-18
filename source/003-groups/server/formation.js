import { db } from '../../_app/server/src/database/db.js'
import { courseAccess, fail, idValue } from '../../_shared/server/shared/business/access.js'
import {
  courseGroupingIssue,
  studentGroupActionCounts,
} from '../../_shared/server/shared/business/groupMembers.js'
import { nowText } from '../../_shared/server/shared/base/time.js'
import { createGroup, updateGroup, listCourseGroups, groupTitle } from './courseGroups.js'

function rules(id) {
  const row = db.prepare('SELECT * FROM group_formation WHERE course_id=?').get(id)
  return row ?? { state: 'inactive', min_size: 3, max_size: 6 }
}

function roster(id) {
  return db
    .prepare(
      `SELECT u.id,u.name,u.username FROM course_students c JOIN users u ON u.id=c.student_id
    WHERE c.course_id=? AND u.status='active' AND u.role='student' ORDER BY u.id`,
    )
    .all(id)
}

function membership(id, student) {
  return db
    .prepare('SELECT course_group_id FROM course_group_members WHERE course_id=? AND student_id=?')
    .get(id, student)?.course_group_id
}

function record(id, user, action, detail) {
  db.prepare(
    'INSERT INTO group_formation_events(course_id,actor_id,action,detail,created_at) VALUES(?,?,?,?,?)',
  ).run(id, user.id, action, JSON.stringify(detail), nowText())
}

export function getGroupFormation(courseId, user) {
  const course = courseAccess(courseId, user, { groups: true })
  const settings = rules(course.id)
  const mine = membership(course.id, user.id)
  const open = settings.state === 'open' && course.status === 'active'
  const own = listCourseGroups(course.id, user)
  const available =
    open && user.role === 'student' && !mine
      ? db
          .prepare(
            `SELECT g.id,g.name,leader.name leader_name,count(m.student_id) size FROM course_groups g
        JOIN course_group_members m ON m.course_group_id=g.id
        JOIN course_students c ON c.course_id=g.course_id AND c.student_id=g.leader_id
        JOIN users leader ON leader.id=g.leader_id AND leader.role='student' AND leader.status='active'
        WHERE g.course_id=?
        GROUP BY g.id HAVING count(m.student_id)<? ORDER BY g.id`,
          )
          .all(course.id, settings.max_size)
      : []
  const requests =
    open && user.role === 'student'
      ? db
          .prepare(
            `SELECT r.*,g.name group_name,leader.name leader_name,u.name student_name,u.username student_username FROM group_join_requests r
        JOIN course_groups g ON g.id=r.group_id JOIN users u ON u.id=r.student_id
        JOIN users leader ON leader.id=g.leader_id
        WHERE g.course_id=? AND (r.student_id=? OR g.leader_id=?) ORDER BY r.id`,
          )
          .all(course.id, user.id, user.id)
      : []
  const eligible =
    user.role === 'teacher' || (open && mine && own[0]?.leader_id === user.id)
      ? roster(course.id)
      : []
  return {
    ...settings,
    ...(user.role === 'teacher'
      ? {
          eligible_count: eligible.length,
          grouping_issue: ['review', 'locked'].includes(settings.state)
            ? courseGroupingIssue(own, new Set(eligible.map(({ id }) => id)), settings)
            : '',
        }
      : {
          pending_action_count: open
            ? studentGroupActionCounts(user.id, course.id).get(course.id) || 0
            : 0,
        }),
    open,
    own,
    available,
    requests,
    user_id: user.id,
    ungrouped: eligible.filter((student) => !membership(course.id, student.id)),
  }
}

function closeRequests(id) {
  db.prepare(
    'DELETE FROM group_join_requests WHERE group_id IN (SELECT id FROM course_groups WHERE course_id=?)',
  ).run(id)
}

export function applyGroupFormationAction(courseId, user, body) {
  return db
    .transaction(() => {
      const course = courseAccess(courseId, user, { groups: true, write: true })
      const settings = rules(course.id)
      const action = body.action
      const mine = membership(course.id, user.id)
      const group = body.group_id
        ? db
            .prepare('SELECT * FROM course_groups WHERE course_id=? AND id=?')
            .get(course.id, idValue(body.group_id))
        : null
      if (body.group_id && !group) fail(404, '小组不存在')
      const eligible = new Set(roster(course.id).map((student) => student.id))
      if (user.role === 'teacher') {
        if (action === 'open' || action === 'save_rules') {
          if (action === 'save_rules' && settings.state !== 'open')
            fail(409, '组队状态已变化，请刷新后再保存规则')
          const min = Number(body.min_size ?? settings.min_size),
            max = Number(body.max_size ?? settings.max_size)
          if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 1 || min > max)
            fail(400, '请填写有效的人数范围')
          db.prepare(
            `INSERT INTO group_formation(course_id,min_size,max_size,state) VALUES(?,?,?,'open')
          ON CONFLICT(course_id) DO UPDATE SET min_size=excluded.min_size,max_size=excluded.max_size,state='open'`,
          ).run(course.id, min, max)
          if (settings.state !== 'open') closeRequests(course.id)
        } else if (action === 'review') {
          if (!['open', 'review'].includes(settings.state)) fail(409, '当前无法停止学生组队')
          db.prepare("UPDATE group_formation SET state='review' WHERE course_id=?").run(course.id)
          closeRequests(course.id)
        } else if (action === 'lock') {
          if (settings.state !== 'review') fail(409, '请先停止学生组队')
          const issue = courseGroupingIssue(listCourseGroups(course.id, user), eligible, settings)
          if (issue) fail(409, issue)
          db.prepare("UPDATE group_formation SET state='locked' WHERE course_id=?").run(course.id)
          closeRequests(course.id)
        } else if (action === 'allocate') {
          if (settings.state !== 'review') fail(409, '请先停止学生组队')
          if (!Array.isArray(body.member_ids)) fail(400, '请选择学生')
          const chosen = [...new Set(body.member_ids.map((value) => idValue(value)))]
          if (
            !chosen.length ||
            chosen.some((student) => !eligible.has(student) || membership(course.id, student))
          )
            fail(409, '部分学生已入组或离课，请刷新名单')
          const members = group
            ? [
                ...db
                  .prepare('SELECT student_id FROM course_group_members WHERE course_group_id=?')
                  .all(group.id)
                  .map((member) => member.student_id),
                ...chosen,
              ]
            : chosen
          if (members.length > settings.max_size) fail(409, '超过小组人数上限')
          const input = {
            name: group?.group_label ?? body.name,
            leader_id: group?.leader_id ?? body.leader_id ?? chosen[0],
            member_ids: members,
            reason: body.reason,
          }
          if (group) updateGroup(group.id, user, input)
          else createGroup(course.id, user, input)
        } else if (action === 'move') {
          const student = idValue(body.student_id)
          const sourceId = membership(course.id, student)
          if (
            !group ||
            !eligible.has(student) ||
            !sourceId ||
            sourceId !== idValue(body.source_group_id) ||
            sourceId === group.id
          )
            fail(409, '学生的小组已变化，请刷新')
          const groups = listCourseGroups(course.id, user)
          const source = groups.find((item) => item.id === sourceId)
          const target = groups.find((item) => item.id === group.id)
          const remaining = source.members.filter((member) => member.id !== student)
          if (target.members.length >= settings.max_size && settings.state !== 'inactive')
            fail(409, '目标小组已满')
          db.prepare(
            'DELETE FROM course_group_members WHERE course_group_id=? AND student_id=?',
          ).run(source.id, student)
          if (!remaining.length) db.prepare('DELETE FROM course_groups WHERE id=?').run(source.id)
          else if (source.leader_id === student) {
            const next = remaining.find((member) => eligible.has(member.id))
            if (!next) fail(409, '原小组没有有效的继任组长')
            db.prepare('UPDATE course_groups SET leader_id=? WHERE id=?').run(next.id, source.id)
          }
          db.prepare(
            'INSERT INTO course_group_members(course_group_id,course_id,student_id) VALUES(?,?,?)',
          ).run(group.id, course.id, student)
          body = {
            action,
            student_id: student,
            source_group_id: source.id,
            source_group_removed: remaining.length === 0,
            group_id: group.id,
            reason: String(body.reason || ''),
          }
        } else fail(400, '未知分组操作')
      } else {
        if (user.role !== 'student' || settings.state !== 'open' || !eligible.has(user.id))
          fail(403, '当前未开放学生自主组队')
        const leader = group?.leader_id === user.id
        if (action === 'create') {
          if (mine) fail(409, '你已加入小组')
          const { number, label, name } = groupTitle(course.id, body.name)
          const created = db
            .prepare(
              'INSERT INTO course_groups(course_id,name,leader_id,created_at,group_number,group_label) VALUES(?,?,?,?,?,?)',
            )
            .run(course.id, name, user.id, nowText(), number, label).lastInsertRowid
          db.prepare(
            'INSERT INTO course_group_members(course_group_id,course_id,student_id) VALUES(?,?,?)',
          ).run(created, course.id, user.id)
          db.prepare(
            'DELETE FROM group_join_requests WHERE student_id=? AND group_id IN (SELECT id FROM course_groups WHERE course_id=?)',
          ).run(user.id, course.id)
        } else if (action === 'leave') {
          if (!group || mine !== group.id) fail(403, '你不属于这个小组')
          db.prepare(
            'DELETE FROM course_group_members WHERE course_group_id=? AND student_id=?',
          ).run(group.id, user.id)
          const next = db
            .prepare(
              "SELECT m.student_id FROM course_group_members m JOIN users u ON u.id=m.student_id WHERE m.course_group_id=? AND u.status='active' ORDER BY m.rowid LIMIT 1",
            )
            .get(group.id)
          if (!next) db.prepare('DELETE FROM course_groups WHERE id=?').run(group.id)
          else if (leader)
            db.prepare('UPDATE course_groups SET leader_id=? WHERE id=?').run(
              next.student_id,
              group.id,
            )
          body = { ...body, group_id: group.id, source_group_removed: !next }
        } else if (action === 'rename' || action === 'transfer') {
          if (!leader) fail(403, '仅组长可执行')
          if (action === 'rename') {
            const { number, label, name } = groupTitle(course.id, body.name, group)
            db.prepare(
              'UPDATE course_groups SET name=?,group_number=?,group_label=? WHERE id=?',
            ).run(name, number, label, group.id)
          } else {
            const student = idValue(body.student_id)
            if (!eligible.has(student) || membership(course.id, student) !== group.id)
              fail(400, '请选择有效组员')
            db.prepare('UPDATE course_groups SET leader_id=? WHERE id=?').run(student, group.id)
          }
        } else if (action === 'request' || action === 'invite') {
          if (!group || (action === 'invite' && !leader)) fail(403, '无权发起此操作')
          if (!eligible.has(group.leader_id)) fail(409, '小组暂时没有有效组长，请联系教师')
          const student = action === 'invite' ? idValue(body.student_id) : user.id
          if (!eligible.has(student) || membership(course.id, student))
            fail(409, '学生已入组或离课')
          if (
            db
              .prepare('SELECT count(*) n FROM course_group_members WHERE course_group_id=?')
              .get(group.id).n >= settings.max_size
          )
            fail(409, '小组已满')
          db.prepare(
            'INSERT OR IGNORE INTO group_join_requests(group_id,student_id,kind) VALUES(?,?,?)',
          ).run(group.id, student, action)
        } else if (action === 'accept' || action === 'reject') {
          const request = db
            .prepare(
              `SELECT r.*,g.leader_id FROM group_join_requests r JOIN course_groups g ON g.id=r.group_id
          WHERE r.id=? AND g.course_id=?`,
            )
            .get(idValue(body.request_id), course.id)
          if (!request) fail(409, '此请求已处理，请刷新')
          if ((request.kind === 'invite' ? request.student_id : request.leader_id) !== user.id)
            fail(403, '无权处理此请求')
          if (action === 'accept') {
            if (!eligible.has(request.leader_id)) fail(409, '小组暂时没有有效组长，请联系教师')
            if (!eligible.has(request.student_id) || membership(course.id, request.student_id))
              fail(409, '学生已入组或离课')
            if (
              db
                .prepare('SELECT count(*) n FROM course_group_members WHERE course_group_id=?')
                .get(request.group_id).n >= settings.max_size
            )
              fail(409, '小组已满')
            db.prepare(
              'INSERT INTO course_group_members(course_group_id,course_id,student_id) VALUES(?,?,?)',
            ).run(request.group_id, course.id, request.student_id)
            db.prepare(
              'DELETE FROM group_join_requests WHERE student_id=? AND group_id IN (SELECT id FROM course_groups WHERE course_id=?)',
            ).run(request.student_id, course.id)
          } else db.prepare('DELETE FROM group_join_requests WHERE id=?').run(request.id)
        } else fail(400, '未知分组操作')
      }
      record(course.id, user, action, body)
      return getGroupFormation(course.id, user)
    })
    .immediate()
}
