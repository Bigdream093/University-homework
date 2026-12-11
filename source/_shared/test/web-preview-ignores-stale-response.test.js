import {
  api,
  assert,
  effectScope,
  failure,
  previewGradeSettings,
  ref,
  test,
  useGradeSettings,
  waitFor,
} from './_support/business-interactions.js'

test('成绩试算：忽略过期响应，失败保留草稿，重试不保存配置', async () => {
  const original = api.defaults.adapter,
    pending = [],
    scope = effectScope(),
    assignments = ref([
      { id: 1, status: 'published', total_score: 100, grade_weight: 40 },
      { id: 2, status: 'published', total_score: 100, grade_weight: 0, is_final: 1 },
    ])
  api.defaults.adapter = (config) =>
    new Promise((resolve, reject) => {
      pending.push({
        url: config.url,
        resolve: () =>
          resolve({
            data: previewGradeSettings(assignments.value, JSON.parse(config.data)),
            status: 200,
            headers: {},
            config,
          }),
        reject: () => reject(failure('试算暂时不可用')),
      })
    })
  try {
    const settings = scope.run(() => useGradeSettings(assignments, () => 1))
    settings.syncSaved({ daily_ratio: 40, final_ratio: 60, grade_absent_mode: 'zero' })
    const first = settings.previewNow()
    await waitFor(() => pending.length === 1)
    settings.draft.daily_ratio = 35
    const second = settings.previewNow()
    await waitFor(() => pending.length === 2)
    pending[1].resolve()
    assert.equal(await second, true)
    pending[0].resolve()
    assert.equal(await first, false)
    assert.equal(settings.preview.value.config.daily_ratio, 35)
    assert.equal(settings.draft.final_ratio, 65)

    settings.draft.daily_ratio = 45
    const failed = settings.previewNow()
    await waitFor(() => pending.length === 3)
    pending[2].reject()
    assert.equal(await failed, false)
    assert.match(settings.previewError.value, /试算暂时不可用/)
    assert.equal(settings.preview.value, null)
    assert.equal(settings.draft.daily_ratio, 45)
    assert.equal(settings.dirty.value, true)

    const retry = settings.previewNow()
    await waitFor(() => pending.length === 4)
    pending[3].resolve()
    assert.equal(await retry, true)
    assert.equal(settings.previewError.value, '')
    assert.equal(settings.preview.value.config.daily_ratio, 45)
    assert.ok(pending.every((request) => request.url === '/courses/1/grade-preview'))
  } finally {
    scope.stop()
    api.defaults.adapter = original
  }
})
