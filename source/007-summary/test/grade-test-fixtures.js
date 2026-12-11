import test from 'node:test'

import assert from 'node:assert/strict'

import { computeScores, computeRawScores } from '../../_shared/server/shared/business/gradeRules.js'

import { parseGradeScore } from '../../_shared/server/shared/business/gradeRules.js'

const a = (id, extra = {}) => ({
  id,
  total_score: 100,
  grade_weight: 20,
  status: 'published',
  ...extra,
})

const graded = (score) => ({ status: 'graded', score })

const config = { daily_ratio: 40, final_ratio: 60, grade_absent_mode: 'zero' }

export { test, assert, computeScores, computeRawScores, parseGradeScore, a, graded, config }
