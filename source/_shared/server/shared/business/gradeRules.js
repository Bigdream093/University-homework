import { round1 } from '../base/numbers.js'
export function parseGradeScore(value, totalScore) {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const score = Number(value)
  return Number.isFinite(score) && score >= 0 && score <= Number(totalScore) ? score : null
}

// 按本次设置选中的期末作业计算，不能沿用保存前的 is_final 标记。
export function dailyWeightSum(assignments, finalAssignmentId, weights = {}) {
  let sum = 0
  for (const assignment of assignments) {
    if (Number(assignment.id) === Number(finalAssignmentId) || assignment.status === 'draft')
      continue
    const weight = Number(weights[assignment.id] ?? assignment.grade_weight ?? 0)
    if (Number.isFinite(weight) && weight > 0) sum += weight
  }
  return round1(sum)
}

// 折算百分制；满分无效或成绩缺失返回 null（该作业整体跳过，避免除零）。
function normalize(score, totalScore) {
  const total = Number(totalScore),
    numericScore = Number(score)
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(numericScore)) return null
  return (numericScore / total) * 100
}

// 三栏成绩计算（未保存设置的页面预览、保存与导出均由服务端使用同一公式）。
// 占比口径：grade_weight 直接存该作业占总成绩的百分比（0-100），平时各项之和必须等于课程平时占比
// （saveGradeConfig 强校验），因此 Σ(折算分×占比)÷100 即平时部分对总成绩的贡献，与按占比配置直观一致。
export function computeRawScores(cells, assignments, config, weightsMatch = true) {
  let weighted = 0,
    weightSum = 0,
    dailyPending = false
  for (const assignment of assignments) {
    if (Number(assignment.is_final) === 1 || assignment.status === 'draft') continue
    const weight = Number(assignment.grade_weight)
    if (!Number.isFinite(weight) || weight <= 0) continue
    const total = Number(assignment.total_score)
    if (!Number.isFinite(total) || total <= 0) {
      dailyPending = true
      continue
    }
    const score = gradedScore(cells[assignment.id], total)
    if (score === null) {
      dailyPending = true
      continue
    }
    weighted += score * weight
    weightSum += weight
  }
  const dailyRequired = config.daily_ratio > 0
  const dailyRaw = dailyRequired && weightSum > 0 ? weighted / weightSum : null
  const finalAssignment = assignments.find(
    (assignment) =>
      Number(assignment.is_final) === 1 && ['published', 'closed'].includes(assignment.status),
  )
  const finalRaw =
    config.final_ratio > 0 && finalAssignment
      ? gradedScore(cells[finalAssignment.id], finalAssignment.total_score)
      : null
  const totalRaw =
    weightsMatch && finalRaw !== null && (!dailyRequired || (!dailyPending && dailyRaw !== null))
      ? ((dailyRaw ?? 0) * config.daily_ratio + finalRaw * config.final_ratio) / 100
      : null
  return {
    daily: dailyRaw,
    final: finalRaw,
    total: totalRaw,
    dailyProvisional: dailyRaw !== null && (dailyPending || !weightsMatch),
  }
}

export function gradedScore(cell, total) {
  if (!cell || cell.not_assigned || cell.status !== 'graded') return null
  const score = parseGradeScore(cell.score, total)
  return score === null ? null : normalize(score, total)
}

export function computeScores(cells, assignments, config, weightsMatch) {
  const raw = computeRawScores(cells, assignments, config, weightsMatch)
  return {
    daily_score: raw.daily === null ? null : round1(raw.daily),
    final_score: raw.final === null ? null : round1(raw.final),
    total_score: raw.total === null ? null : round1(raw.total),
    daily_provisional: raw.dailyProvisional,
  }
}

export function validateGradeConfig(assignments, body = {}, { save = false } = {}) {
  const daily = Number(body.daily_ratio),
    final = round1(100 - daily)
  if (
    body.daily_ratio == null ||
    body.daily_ratio === '' ||
    !Number.isFinite(daily) ||
    daily !== round1(daily) ||
    daily < 0 ||
    final <= 0
  )
    throw Object.assign(new Error('平时占比须为 0% 至 99.9%，期末占比必须大于 0%'), { status: 400 })
  if (save && Number(body.final_ratio) !== final)
    throw Object.assign(new Error('平时占比与期末占比之和必须等于 100'), { status: 400 })
  const finalId =
    body.final_assignment_id == null || body.final_assignment_id === ''
      ? null
      : Number(body.final_assignment_id)
  if (save && finalId === null)
    throw Object.assign(new Error('每门课程必须指定一项期末作业'), { status: 400 })
  if (
    finalId !== null &&
    (!Number.isSafeInteger(finalId) ||
      finalId < 1 ||
      !assignments.some((a) => a.id === finalId && ['published', 'closed'].includes(a.status)))
  )
    throw Object.assign(new Error('请选择本课程已发布或已关闭且参与评分的期末作业'), {
      status: 400,
    })
  const weights = Object.fromEntries(assignments.map((a) => [a.id, Number(a.grade_weight || 0)]))
  const seen = new Set()
  if (body.weights !== undefined && !Array.isArray(body.weights))
    throw Object.assign(new Error('作业权重清单无效'), { status: 400 })
  for (const item of body.weights || []) {
    if (!item || typeof item !== 'object' || Array.isArray(item))
      throw Object.assign(new Error('作业权重无效'), { status: 400 })
    const id = Number(item.assignment_id),
      weight = Number(item.grade_weight)
    if (
      seen.has(id) ||
      !Object.hasOwn(weights, id) ||
      item.grade_weight == null ||
      (typeof item.grade_weight !== 'number' &&
        (typeof item.grade_weight !== 'string' || !item.grade_weight.trim())) ||
      !Number.isFinite(weight) ||
      weight < 0 ||
      weight > 100
    )
      throw Object.assign(new Error('作业权重无效'), { status: 400 })
    seen.add(id)
    weights[id] = weight
  }
  if (!save && body.distribute === true) {
    const rows = assignments.filter((a) => a.id !== finalId && a.status !== 'draft'),
      total = Math.round(daily * 10)
    let remainder = rows.length ? total % rows.length : 0
    for (const a of assignments) {
      if (a.id === finalId) continue
      weights[a.id] =
        a.status === 'draft'
          ? 0
          : (Math.floor(total / rows.length) + (remainder-- > 0 ? 1 : 0)) / 10
    }
  }
  const configured = assignments.map((a) => ({
    ...a,
    grade_weight: weights[a.id],
    is_final: a.id === finalId ? 1 : 0,
  }))
  const config = {
    daily_ratio: daily,
    final_ratio: final,
  }
  const weightSum = dailyWeightSum(configured, finalId, weights)
  if (save && weightSum !== daily)
    throw Object.assign(
      new Error(`平时各项占比之和（${weightSum}%）必须等于平时占比（${daily}%）`),
      { status: 400 },
    )
  return {
    config,
    assignments: configured,
    weights,
    final_assignment_id: finalId,
    weight_sum: weightSum,
    daily_target: round1(daily),
    weights_match: weightSum === round1(daily),
  }
}

export { validateGradeConfig as previewGradeSettings }
