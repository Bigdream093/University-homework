import api from '../../_shared/web/shared/base/api/apiRequest.js'
import { validateGradeResult, validateSingleReturnResult } from './contracts.js'

export function buildGradingItem(row) {
  return {
    id: row.id,
    kind: row.kind || (String(row.api_base || '').startsWith('/group-') ? 'group' : 'individual'),
    expected_status: row.status,
    expected_submit_count: row.submit_count,
  }
}

export async function gradeSubmission(assignmentId, row, payload) {
  const { data } = await api.post(`/assignments/${assignmentId}/grade`, {
    ...payload,
    ...buildGradingItem(row),
  })
  return validateGradeResult(data)
}

export async function returnSubmission(assignmentId, row, payload) {
  const { data } = await api.post(`/assignments/${assignmentId}/batch-return`, {
    ...payload,
    items: [buildGradingItem(row)],
  })
  return validateSingleReturnResult(data)
}
