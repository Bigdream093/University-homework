import { checkPolicy } from '../responseChecks.js'
import api from '../../../_shared/web/shared/base/api/apiRequest.js'

export function useSubmitPolicy({ assignmentId, context, serverLate, syncServerTime }) {
  async function refreshPolicy(targetAssignmentId, reference) {
    const { data } = await api.get(`/assignments/${targetAssignmentId}/submission-policy`, {
      headers: { 'X-Client-Reference': reference },
    })
    if (String(assignmentId()) !== targetAssignmentId) return false
    checkPolicy(data)
    context.value = {
      ...context.value,
      can_submit: data.can_submit,
      effective_deadline: data.effective_deadline,
    }
    syncServerTime(data.server_now)
    serverLate.value = data.is_late
    return data.can_submit
  }

  function failureCategory(error, uncertain) {
    if (uncertain) return '服务器保存状态尚未确认'
    const status = error.response?.status
    if (!status) return '网络连接中断'
    if (status === 413) return '文件超过作业限制'
    if (status === 409) return '提交版本冲突'
    if (status >= 500) return '服务器处理异常'
    return '提交校验未通过'
  }

  return { refreshPolicy, failureCategory }
}
