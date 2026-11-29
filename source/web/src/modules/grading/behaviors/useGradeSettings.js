import { computed, reactive, ref, watch, onScopeDispose } from 'vue'
import api, { messageOf } from '../../../shared/base/api/apiRequest.js'

export function useGradeSettings(assignments, courseId) {
  const savedConfig = ref({
    daily_ratio: 40,
    final_ratio: 60,
    grade_absent_mode: 'zero',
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
      value.grade_absent_mode,
      value.final_assignment_id,
      assignments.value.map((a) => Number(value.weights[a.id] ?? 0)),
    ])
  const dirty = computed(() => snapshotOf(draft) !== snapshotOf(savedConfig.value))
  const finalCandidates = computed(() => assignments.value.filter((a) => a.status !== 'draft'))
  const weightRows = computed(() =>
    assignments.value.filter((a) => a.id !== Number(draft.final_assignment_id)),
  )
  const finalAssignment = computed(
    () => assignments.value.find((a) => a.id === Number(draft.final_assignment_id)) || null,
  )
  const weightSum = computed(() => preview.value?.weight_sum ?? null)
  const dailyTarget = computed(() => preview.value?.daily_target ?? null)
  const weightsMatch = computed(() => Boolean(preview.value?.weights_match))
  function syncSaved(config) {
    applying = true
    const final = assignments.value.find((a) => Number(a.is_final) === 1)
    savedConfig.value = {
      ...config,
      final_assignment_id: final?.id || null,
      weights: Object.fromEntries(assignments.value.map((a) => [a.id, Number(a.grade_weight)])),
    }
    Object.assign(draft, savedConfig.value, { weights: { ...savedConfig.value.weights } })
    applying = false
  }
  function payload(distribute = false) {
    return {
      ...draft,
      distribute,
      weights: assignments.value.map((a) => ({
        assignment_id: a.id,
        grade_weight: Number(draft.weights[a.id]),
      })),
    }
  }
  async function previewNow(distribute = false) {
    clearTimeout(timer)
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
    () => {
      if (applying) return
      sequence++
      clearTimeout(timer)
      preview.value = null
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
