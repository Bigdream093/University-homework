import {
  assert,
  previewGradeSettings,
  ref,
  test,
} from '../../_shared/test/_support/business-interactions.js'

test('成绩占比：20项作业的1%平时占比可按0.1%分配并精确合计', () => {
  const assignments = ref([
    ...Array.from({ length: 20 }, (_, index) => ({
      id: index + 1,
      status: 'published',
      grade_weight: 0,
      is_final: 0,
    })),
    { id: 99, status: 'published', grade_weight: 0, is_final: 1 },
  ])
  const settings = previewGradeSettings(assignments.value, {
    daily_ratio: 1,
    grade_absent_mode: 'zero',
    final_assignment_id: 99,
    distribute: true,
  })
  const values = Object.entries(settings.weights)
    .filter(([id]) => Number(id) !== 99)
    .map(([, value]) => value)
  assert.equal(settings.weight_sum, 1)
  assert.equal(settings.weights_match, true)
  assert.equal(values.filter((value) => value === 0.1).length, 10)
  assert.equal(values.filter((value) => value === 0).length, 10)
})
