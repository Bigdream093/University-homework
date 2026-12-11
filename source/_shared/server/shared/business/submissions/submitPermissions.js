// 列表与提交上下文共用权限规则；调用方负责加载课程、作业与当前学生的小组。
export function canSubmitAssignment(assignment, courseStatus, group, studentId) {
  return (
    assignment.status === 'published' &&
    courseStatus !== 'archived' &&
    (assignment.work_mode !== 'group' ||
      Boolean(
        group && (assignment.group_submit_policy === 'any' || group.submitter_id === studentId),
      ))
  )
}

export function resubmissionRule(row, assignment) {
  if (!row || row.status === 'returned') return { error: null, consumesAttempt: false }
  if (row.status === 'graded')
    return { error: '作业已经评分，不能自行修改；如需修改请联系老师退回' }
  if (row.status !== 'submitted') return { error: '当前作业状态不支持重新提交' }
  if (
    assignment.allow_resubmit_count !== -1 &&
    Number(row.resubmit_count || 0) >= assignment.allow_resubmit_count
  )
    return { error: '已达到允许自行重交次数；如需修改请联系老师退回' }
  return { error: null, consumesAttempt: true }
}
