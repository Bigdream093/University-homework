import { assignmentAccess } from './access.js'
import { nowText } from '../base/time.js'
import { assignmentView } from './responseViews.js'

export function getAssignmentDetail(assignmentId, user) {
  const assignment = assignmentAccess(assignmentId, user)
  delete assignment.teacher_id
  return assignmentView({ ...assignment, server_now: nowText() })
}
