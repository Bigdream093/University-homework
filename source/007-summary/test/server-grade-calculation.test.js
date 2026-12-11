import {
  a,
  assert,
  computeRawScores,
  computeScores,
  config,
  graded,
  test,
} from './grade-test-fixtures.js'

test('shared scores: all daily work awaiting grading yields null, final is normalized and rounded', () => {
  const assignments = [a(1), a(2, { total_score: 50 }), a(3, { is_final: 1, total_score: 80 })]
  const cells = {
    1: { status: 'submitted', score: null },
    2: { status: 'submitted', score: null },
    3: graded(53),
  }
  assert.deepEqual(computeScores(cells, assignments, config), {
    daily_score: null,
    final_score: 66.3,
    total_score: null,
    daily_provisional: false,
  })
})

test('shared scores: draft, zero/invalid weight and invalid total do not contribute', () => {
  const assignments = [
    a(1),
    a(2, { status: 'draft' }),
    a(3, { total_score: 0 }),
    a(4, { grade_weight: 0 }),
    a(5, { grade_weight: 'bad' }),
  ]
  assert.equal(computeScores({ 1: graded(80) }, assignments, config).daily_score, 80)
})

test('shared scores: fractional weights and normalized decimals round only at output', () => {
  const assignments = [
    a(1, { grade_weight: 17.5 }),
    a(2, { grade_weight: 17.5, total_score: 50 }),
    a(3, { is_final: 1, total_score: 80 }),
  ]
  const cells = { 1: graded(83.37), 2: graded(41.19), 3: graded(71.11) }
  assert.deepEqual(
    computeScores(cells, assignments, { ...config, daily_ratio: 35, final_ratio: 65 }),
    { daily_score: 82.9, final_score: 88.9, total_score: 86.8, daily_provisional: false },
  )
})

test('shared scores: total waits for final; 100% final and empty courses', () => {
  assert.equal(
    computeScores({ 1: graded(70) }, [a(1), a(2, { is_final: 1 })], config).total_score,
    null,
  )
  const finalOnly = { daily_ratio: 0, final_ratio: 100 }
  const assignments = [a(1), a(2, { is_final: 1 })]
  assert.deepEqual(computeScores({ 1: graded(70), 2: graded(0) }, assignments, finalOnly), {
    daily_score: null,
    final_score: 0,
    total_score: 0,
    daily_provisional: false,
  })
  assert.equal(computeScores({ 2: graded(null) }, assignments, finalOnly).total_score, null)
  assert.deepEqual(computeScores({}, [], config), {
    daily_score: null,
    final_score: null,
    total_score: null,
    daily_provisional: false,
  })
})

test('shared scores: normalization and daily/final weighting', () => {
  assert.deepEqual(
    computeScores(
      { 1: graded(40), 2: graded(90) },
      [a(1, { total_score: 50 }), a(2, { is_final: 1 })],
      config,
    ),
    { daily_score: 80, final_score: 90, total_score: 86, daily_provisional: false },
  )
})

test('shared scores: round once after weighted calculation, including 2.55 boundary', () => {
  assert.equal(computeScores({ 1: graded(2.55) }, [a(1)], config).daily_score, 2.6)
  const cells = { 1: graded(2.55), 2: graded(9.94) }
  assert.equal(computeRawScores(cells, [a(1), a(2, { is_final: 1 })], config).total, 6.984)
  assert.equal(computeScores(cells, [a(1), a(2, { is_final: 1 })], config).total_score, 7)
})

test('shared scores: pending work skips weights until a grade is confirmed, including zero', () => {
  const assignments = [a(1), a(2), a(3), a(4), a(5, { is_final: 1 })]
  const cells = {
    1: graded(90),
    2: { status: 'returned' },
    3: { not_assigned: true },
    5: graded(0),
  }
  const ratios = { daily_ratio: 80, final_ratio: 20 }
  assert.deepEqual(computeScores(cells, assignments, ratios), {
    daily_score: 90,
    final_score: 0,
    total_score: null,
    daily_provisional: true,
  })
  assert.deepEqual(
    computeScores({ ...cells, 2: graded(90), 3: graded(0), 4: graded(0) }, assignments, ratios),
    {
      daily_score: 45,
      final_score: 0,
      total_score: 36,
      daily_provisional: false,
    },
  )
})
