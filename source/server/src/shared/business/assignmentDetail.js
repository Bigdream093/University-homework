import { assignmentAccess } from './access.js'
import { nowText } from '../base/time.js'

export function getAssignmentDetail(assignmentId, user) {
  const assignment = assignmentAccess(assignmentId, user)
  delete assignment.teacher_id
  return { ...assignment, server_now: nowText() }
}
