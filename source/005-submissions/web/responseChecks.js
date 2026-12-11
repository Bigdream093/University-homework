import {
  record,
  positiveId,
  statuses,
  invalid,
} from '../../_shared/web/shared/base/api/validation.js'

export function checkPage(data) {
  if (
    !record(data) ||
    !record(data.assignment) ||
    !positiveId(data.assignment.id) ||
    !record(data.context) ||
    typeof data.context.can_submit !== 'boolean' ||
    !(data.submission === null || (record(data.submission) && statuses.has(data.submission.status)))
  )
    invalid('作业页面')
  return data
}

export function checkAnswerView(data) {
  if (
    !record(data) ||
    !record(data.answer_values) ||
    Object.values(data.answer_values).some((value) => typeof value !== 'string')
  )
    invalid('必答题答案')
  return data
}

export function checkPolicy(data) {
  if (!record(data) || typeof data.can_submit !== 'boolean' || typeof data.is_late !== 'boolean')
    invalid('提交规则')
  return data
}
