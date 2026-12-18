import { computed, reactive, ref, watch, onScopeDispose } from 'vue'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'

const defaultRatios = { daily_ratio: 40, final_ratio: 60 }

export function useGradeSettings(assignments, courseId) {
  const savedConfig = ref({
    ...defaultRatios,
    final_assignment_id: null,
    weights: {},
  })
  const draft = reactive({ ...savedConfig.value, weights: {} })
  const preview = ref(null),
    previewing = ref(false),
    previewError = ref('')
  let timer,
    sequence = 0,
    applying = false,
    disposed = false
  const snapshotOf = (value) =>
    JSON.stringify([
      Number(value.daily_ratio),
      value.final_assignment_id,
      assignments.value.map((a) => Number(value.weights[a.id] ?? 0)),
    ])
  const dirty = computed(() => snapshotOf(draft) !== snapshotOf(savedConfig.value))
  const finalCandidates = computed(() =>
    assignments.value.filter(
      (a) => ['published', 'closed'].includes(a.status) && Number(a.counts_toward_grade ?? 1) === 1,
    ),
  )
  const weightRows = computed(() =>
    finalCandidates.value.filter((a) => a.id !== Number(draft.final_assignment_id)),
  )
  const finalAssignment = computed(
    () => finalCandidates.value.find((a) => a.id === Number(draft.final_assignment_id)) || null,
  )
  const weightSum = computed(() => preview.value?.weight_sum ?? null)
  const dailyTarget = computed(() => preview.value?.daily_target ?? null)
  const weightsMatch = computed(() => Boolean(preview.value?.weights_match))
  function syncSaved(config = defaultRatios, { keepDraft = false } = {}) {
    applying = true
    const final = assignments.value.find((a) => Number(a.is_final) === 1)
    savedConfig.value = {
      ...config,
      final_assignment_id: final?.id || null,
      weights: Object.fromEntries(assignments.value.map((a) => [a.id, Number(a.grade_weight)])),
    }
    if (!keepDraft)
      Object.assign(draft, savedConfig.value, { weights: { ...savedConfig.value.weights } })
    applying = false
  }
  function payload(distribute = false) {
    return {
      daily_ratio: draft.daily_ratio,
      final_ratio: draft.final_ratio,
      final_assignment_id: draft.final_assignment_id,
      distribute,
      weights: assignments.value.map((a) => ({
        assignment_id: a.id,
        grade_weight: Number(draft.weights[a.id]),
      })),
    }
  }
  async function previewNow(distribute = false) {
    clearTimeout(timer)
    if (disposed || !courseId()) return false
    const id = String(courseId()),
      snapshot = snapshotOf(draft),
      current = ++sequence
    previewing.value = true
    previewError.value = ''
    try {
      const { data } = await api.post('/courses/' + id + '/grade-preview', payload(distribute))
      if (
        disposed ||
        current !== sequence ||
        String(courseId()) !== id ||
        snapshot !== snapshotOf(draft)
      )
        return false
      applying = true
      draft.final_ratio = data.config.final_ratio
      if (distribute) draft.weights = { ...data.weights }
      applying = false
      preview.value = data
      return true
    } catch (error) {
      if (current === sequence && !disposed) {
        preview.value = null
        previewError.value = messageOf(error)
      }
      return false
    } finally {
      if (current === sequence && !disposed) previewing.value = false
    }
  }
  watch(
    () => [String(courseId()), snapshotOf(draft)],
    ([id], [previousId]) => {
      if (applying) return
      sequence++
      clearTimeout(timer)
      preview.value = null
      previewError.value = ''
      previewing.value = false
      if (id !== previousId || !courseId()) return
      timer = setTimeout(() => previewNow(), 200)
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => {
    disposed = true
    sequence++
    clearTimeout(timer)
  })
  return {
    draft,
    dirty,
    syncSaved,
    finalCandidates,
    weightRows,
    weightSum,
    dailyTarget,
    weightsMatch,
    finalAssignment,
    preview,
    previewing,
    previewError,
    previewNow,
    distributeEvenly: () => previewNow(true),
  }
}
