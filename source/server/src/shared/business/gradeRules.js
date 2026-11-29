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
// 计入方式：zero=未交/未评均按0计入；skip_ungraded=未评（已交待批改、已退回）跳过，其占比按比例
// 分摊给已计入项，未交/未安排仍按0计入。草稿作业从未发布，学生不可能提交，一律不参与计算。
export function computeRawScores(cells, assignments, config) {
  let weighted = 0,
    weightSum = 0
  for (const assignment of assignments) {
    if (Number(assignment.is_final) === 1 || assignment.status === 'draft') continue
    const weight = Number(assignment.grade_weight)
    if (!Number.isFinite(weight) || weight <= 0) continue
    const total = Number(assignment.total_score)
    if (!Number.isFinite(total) || total <= 0) continue
    const cell = cells[assignment.id]
    const graded =
      cell && !cell.not_assigned && cell.status === 'graded' && Number.isFinite(Number(cell.score))
    if (graded) {
      weighted += (Number(cell.score) / total) * 100 * weight
      weightSum += weight
    } else if (!cell || cell.not_assigned || config.grade_absent_mode === 'zero') {
      weightSum += weight
    }
  }
  const dailyRaw = weightSum > 0 ? weighted / weightSum : null
  const finalAssignment = assignments.find(
    (assignment) => Number(assignment.is_final) === 1 && assignment.status !== 'draft',
  )
  let finalRaw = null
  if (finalAssignment) {
    const cell = cells[finalAssignment.id]
    if (
      cell &&
      !cell.not_assigned &&
      cell.status === 'graded' &&
      Number.isFinite(Number(cell.score))
    ) {
      finalRaw = normalize(cell.score, finalAssignment.total_score)
    }
  }
  const totalRaw =
    dailyRaw !== null && finalRaw !== null
      ? (dailyRaw * config.daily_ratio) / 100 + (finalRaw * config.final_ratio) / 100
      : dailyRaw !== null
        ? dailyRaw
        : finalRaw
  return { daily: dailyRaw, final: finalRaw, total: totalRaw }
}

export function computeScores(cells, assignments, config) {
  const raw = computeRawScores(cells, assignments, config)
  return {
    daily_score: raw.daily === null ? null : round1(raw.daily),
    final_score: raw.final === null ? null : round1(raw.final),
    total_score: raw.total === null ? null : round1(raw.total),
  }
}

export function previewGradeSettings(assignments, body = {}) {
  const daily = Number(body.daily_ratio),
    final = round1(100 - daily)
  if (!Number.isFinite(daily) || daily < 0 || daily > 100)
    throw Object.assign(new Error('占比必须是 0-100 之间的数字'), { status: 400 })
  const finalId =
    body.final_assignment_id == null || body.final_assignment_id === ''
      ? null
      : Number(body.final_assignment_id)
  if (
    finalId !== null &&
    (!Number.isSafeInteger(finalId) ||
      finalId < 1 ||
      !assignments.some((a) => a.id === finalId && a.status !== 'draft'))
  )
    throw Object.assign(new Error('期末作业不属于本课程或仍是草稿'), { status: 400 })
  const weights = Object.fromEntries(assignments.map((a) => [a.id, Number(a.grade_weight || 0)]))
  const seen = new Set()
  if (body.weights !== undefined && !Array.isArray(body.weights))
    throw Object.assign(new Error('作业权重清单无效'), { status: 400 })
  for (const item of body.weights || []) {
    if (!item || typeof item !== 'object')
      throw Object.assign(new Error('作业权重无效'), { status: 400 })
    const id = Number(item.assignment_id),
      weight = Number(item.grade_weight)
    if (seen.has(id) || !(id in weights) || !Number.isFinite(weight) || weight < 0 || weight > 100)
      throw Object.assign(new Error('作业权重无效'), { status: 400 })
    seen.add(id)
    weights[id] = weight
  }
  if (body.distribute === true) {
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
    grade_absent_mode: body.grade_absent_mode === 'skip_ungraded' ? 'skip_ungraded' : 'zero',
  }
  const weightSum = dailyWeightSum(configured, finalId, weights)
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
