import { parseChinaTime } from './parseChinaTime.js'

const DEADLINE_WARNING_HOURS = 24

export function pendingAssignment(a) {
  return (
    a.status === 'published' &&
    !a.not_assigned &&
    a.can_submit === true &&
    (!a.submission_status || a.submission_status === 'returned')
  )
}
export function assignmentPriority(a, deadlineState) {
  if (!pendingAssignment(a)) return 5
  if (a.submission_status === 'returned') return 1
  if (deadlineState?.kind === 'late') return 0
  if (deadlineState?.kind === 'warning') return 2
  if (deadlineState?.remainingMs != null) return 3
  return 4
}

export function compareAssignmentPriority(a, b, aState, bState) {
  const difference = assignmentPriority(a, aState) - assignmentPriority(b, bState)
  if (difference || !pendingAssignment(a) || !pendingAssignment(b)) return difference
  const left = aState?.remainingMs ?? Infinity
  const right = bState?.remainingMs ?? Infinity
  return left === right ? 0 : left < right ? -1 : 1
}

export function studentAssignmentAction(a, deadlineKind) {
  if (a.submission_status === 'graded') return '查看批改反馈'
  if (a.not_assigned) return '查看作业要求'
  if (a.can_submit === true && a.status === 'published') {
    if (a.submission_status === 'returned') return '修改并重新提交'
    if (a.submission_status === 'submitted') return '重新提交'
    return deadlineKind === 'late' ? '立即补交' : '去提交'
  }
  if (a.group_readonly) return '查看小组提交'
  return a.submission_status ? '查看提交记录' : '查看作业要求'
}

export function pickReminderAssignment(assignments, now = Date.now()) {
  let selected = null
  let selectedState = null
  for (const a of assignments) {
    if (!pendingAssignment(a)) continue
    const state = getDeadlineState(a.effective_deadline, now)
    if (state.remainingMs == null && a.submission_status !== 'returned') continue
    if (!selected || compareAssignmentPriority(a, selected, state, selectedState) < 0) {
      selected = a
      selectedState = state
    }
  }
  return selected
}

export function getDeadlineState(deadline, now = Date.now()) {
  const deadlineTimestamp = parseChinaTime(deadline)
  if (deadlineTimestamp === null) return { kind: 'none', text: '不限时间', remainingMs: null }

  const remainingMs = deadlineTimestamp - Math.floor(now / 1000) * 1000
  if (remainingMs < 0) {
    return { kind: 'late', text: '已超过截止时间，提交将记为迟交', remainingMs }
  }

  if (remainingMs <= DEADLINE_WARNING_HOURS * 60 * 60 * 1000) {
    const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60000))
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    const timeText = hours > 0 ? `${hours}小时${minutes ? `${minutes}分钟` : ''}` : `${minutes}分钟`
    return { kind: 'warning', text: `距离截止还有${timeText}`, remainingMs }
  }

  return { kind: 'normal', text: `截止：${deadline}`, remainingMs }
}

export function formatRemainingTime(state) {
  const remaining = state?.remainingMs
  if (remaining == null) return ''
  if (remaining < 0) return '已截止'
  if (state.kind === 'warning') return state.text.replace('距离截止还有', '剩余 ')

  const totalHours = Math.floor(remaining / 3_600_000)
  const days = Math.floor(totalHours / 24)
  const hours = totalHours % 24
  return `剩余 ${days} 天${hours ? ` ${hours} 小时` : ''}`
}
