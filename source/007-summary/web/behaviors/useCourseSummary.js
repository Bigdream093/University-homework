import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import { validateCourseSummary } from '../../../006-grading/web/contracts.js'
import { useGradeSettings } from './useGradeSettings.js'
import { useSummaryPreviews } from './useSummaryPreviews.js'

export function useCourseSummary(props, downloadTask) {
  const loading = ref(false),
    assignments = ref([]),
    students = ref([])
  const keyword = ref(''),
    onlyCourseGrades = ref(false),
    saving = ref(false),
    exporting = ref(false)
  const settings = useGradeSettings(assignments, () => props.courseId)
  const { draft, dirty, syncSaved, weightsMatch, weightSum, dailyTarget, finalAssignment } =
    settings
  let loadSequence = 0
  let activeCourseId
  const loadError = ref('')
  const saveError = ref('')
  const savedNotice = ref(false)
  const { redeemTickets, applyTickets, clearTickets } = useSummaryPreviews(students, assignments)
  async function load() {
    const sequence = ++loadSequence,
      courseId = props.courseId,
      compact = onlyCourseGrades.value
    loadError.value = ''
    const courseKey = String(courseId ?? '')
    if (courseKey !== activeCourseId) {
      activeCourseId = courseKey
      saveError.value = ''
      savedNotice.value = false
      clearTickets()
      assignments.value = []
      students.value = []
      syncSaved()
    }
    loading.value = Boolean(courseId)
    if (!courseId) return false
    try {
      const { data } = await api.get(`/courses/${courseId}/summary`, {
        params: compact ? { view: 'course-grades' } : undefined,
      })
      if (sequence !== loadSequence || String(props.courseId) !== String(courseId)) return false
      validateCourseSummary(data)
      const draftSnapshot = dirty.value
        ? {
            daily_ratio: draft.daily_ratio,
            final_ratio: draft.final_ratio,
            final_assignment_id: draft.final_assignment_id,
            weights: { ...draft.weights },
          }
        : null
      clearTickets()
      assignments.value = data.assignments
      students.value = data.students
      syncSaved(data.config)
      if (draftSnapshot) {
        draftSnapshot.weights = Object.fromEntries(
          assignments.value.map((assignment) => [
            assignment.id,
            draftSnapshot.weights[assignment.id] ?? Number(assignment.grade_weight ?? 0),
          ]),
        )
        Object.assign(draft, draftSnapshot)
      }
      await settings.previewNow()
      return sequence === loadSequence && String(props.courseId) === String(courseId)
    } catch (error) {
      if (sequence === loadSequence) {
        loadError.value = messageOf(error)
        ElMessage.error(loadError.value)
      }
      return false
    } finally {
      if (sequence === loadSequence) loading.value = false
    }
  }

  async function saveConfig({ silent = false } = {}) {
    if (!props.courseId || props.readonly || loadError.value || loading.value || saving.value)
      return false
    saveError.value = ''
    if (!finalAssignment.value) {
      ElMessage.warning('每门课程必须指定一项期末作业')
      return false
    }
    const courseId = props.courseId
    saving.value = true
    try {
      const previewed = await settings.previewNow()
      if (!previewed || props.courseId !== courseId || props.readonly) return false
      if (!weightsMatch.value) {
        ElMessage.warning(
          `平时各项占比之和（${weightSum.value}%）必须等于平时占比（${dailyTarget.value}%）`,
        )
        return false
      }
      const submitted = {
        daily_ratio: Number(draft.daily_ratio),
        final_ratio: Number(draft.final_ratio),
        final_assignment_id: draft.final_assignment_id || null,
        weights: assignments.value.map((assignment) => ({
          assignment_id: assignment.id,
          grade_weight: Number(draft.weights[assignment.id]),
        })),
      }
      const { data } = await api.put(`/courses/${courseId}/grade-config`, submitted)
      if (props.courseId !== courseId) return false
      const savedWeights = new Map(
        submitted.weights.map(({ assignment_id, grade_weight }) => [assignment_id, grade_weight]),
      )
      for (const assignment of assignments.value) {
        if (savedWeights.has(assignment.id))
          assignment.grade_weight = savedWeights.get(assignment.id)
        assignment.is_final =
          Number(assignment.id) === Number(submitted.final_assignment_id) ? 1 : 0
      }
      syncSaved(data.config, { keepDraft: true })
      savedNotice.value = true
      const reloaded = await load()
      if (props.courseId === courseId) {
        if (!reloaded && loadError.value) ElMessage.warning('成绩设置已保存，但成绩表刷新失败')
        else if (!silent) ElMessage.success('成绩设置已保存')
      }
      return true
    } catch (error) {
      if (props.courseId === courseId) {
        saveError.value = messageOf(error)
        ElMessage.error(saveError.value)
      }
      return false
    } finally {
      saving.value = false
    }
  }

  async function markAbsenceZero(student, assignment) {
    if (!props.courseId || props.readonly || loading.value || loadError.value) return
    const courseId = props.courseId
    const groupId = student.cells[assignment.id]?.assignment_group_id
    const subject = groupId
      ? { kind: 'group', assignment_group_id: groupId }
      : { kind: 'individual', student_id: student.id }
    const name = groupId ? `${student.name}所在小组的所有成员` : student.name
    try {
      await ElMessageBox.confirm(`将「${name}」的「${assignment.title}」记为 0 分？`, '确认记分', {
        type: 'warning',
      })
    } catch {
      return
    }
    if (props.courseId !== courseId || props.readonly) return
    try {
      await api.post(`/assignments/${assignment.id}/absence-zero`, subject)
      if (props.courseId === courseId) await load()
    } catch (error) {
      ElMessage.error(messageOf(error))
    }
  }

  async function exportExcel() {
    if (!props.courseId || loadError.value || loading.value || exporting.value) return
    const courseId = props.courseId
    const fileName = `${props.courseName || '课程'}-成绩汇总.xlsx`
    exporting.value = true
    try {
      if (dirty.value && !props.readonly) {
        const ok = await saveConfig({ silent: true })
        if (!ok || props.courseId !== courseId) return
        ElMessage.success(
          dirty.value
            ? '将按本次保存的设置导出，保存期间的新修改仍未保存'
            : '未保存的成绩设置已保存',
        )
      }
      const pending = students.value.filter((s) => s.scores?.total_score === null).length
      if (pending) {
        try {
          await ElMessageBox.confirm(
            `全班还有 ${pending} 人总成绩待定。导出表中的暂算平时成绩将用浅黄色标出。是否继续导出？`,
            '成绩尚未全部确定',
            { type: 'warning', confirmButtonText: '继续导出', cancelButtonText: '取消' },
          )
        } catch {
          return
        }
        if (props.courseId !== courseId) return
      }
      await downloadTask.start({
        endpoint: window.mohenDesktop?.supportsCourseSummaryDownload
          ? `/api/courses/${courseId}/summary/export`
          : undefined,
        ticket: { kind: 'course-summary', id: Number(courseId) },
        fileName,
      })
    } finally {
      exporting.value = false
    }
  }

  const visibleAssignments = computed(() =>
    onlyCourseGrades.value || Number(draft.daily_ratio) <= 0
      ? []
      : settings.finalCandidates.value.filter(
          (a) => a.id !== finalAssignment.value?.id && Number(draft.weights[a.id]) > 0,
        ),
  )
  const finalColumnAssignment = computed(() =>
    onlyCourseGrades.value ? null : finalAssignment.value,
  )
  // 权重调整后只为可见作业（含期末列）加载首张缩略图。
  watch([visibleAssignments, finalColumnAssignment, students], ([daily, final, rows]) => {
    const columns = final ? [...daily, final] : daily
    const ids = rows.flatMap((student) =>
      columns.map((a) => student.cells[a.id]?.previews?.[0]?.id).filter(Boolean),
    )
    if (ids.length) void redeemTickets(ids)
  })
  const scoredStudents = computed(() => {
    const scores = new Map((settings.preview.value?.students || []).map((s) => [s.id, s.scores]))
    return students.value.map((student) => {
      const value = scores.get(student.id) || (!dirty.value ? student.scores : null)
      return {
        ...student,
        live: {
          daily: value?.daily_score ?? null,
          dailyProvisional: value?.daily_provisional ?? false,
          final: value?.final_score ?? null,
          total: value?.total_score ?? null,
          totalPending: Boolean(value && value.total_score === null),
        },
      }
    })
  })
  const tableRows = computed(() => {
    const search = keyword.value.trim().toLowerCase()
    return scoredStudents.value.filter(
      (student) =>
        !search ||
        String(student.username).toLowerCase().includes(search) ||
        String(student.name).toLowerCase().includes(search),
    )
  })

  const saveDisabled = computed(
    () =>
      !dirty.value ||
      props.readonly ||
      !finalAssignment.value ||
      !weightsMatch.value ||
      settings.previewing.value ||
      loading.value ||
      saving.value ||
      Boolean(loadError.value),
  )
  const saveStatus = computed(() => {
    if (props.readonly) return '课程已归档，成绩设置只读'
    if (saving.value) return '正在保存成绩设置…'
    if (!finalAssignment.value)
      return settings.finalCandidates.value.length
        ? '请选择期末作业后再保存'
        : '没有可选的期末作业：请先发布一项参与评分的作业'
    if (!dirty.value) return savedNotice.value ? '成绩设置已保存' : '没有未保存的设置'
    if (saveError.value) return `未保存：${saveError.value}`
    if (settings.previewError.value) return '试算失败，请重试预览后保存'
    if (!settings.preview.value || settings.previewing.value) return '正在核对成绩占比…'
    if (!weightsMatch.value) return `平时作业合计 ${weightSum.value}%，应为 ${dailyTarget.value}%`
    return '修改未保存'
  })
  watch(
    () => [draft.daily_ratio, draft.final_assignment_id, ...Object.values(draft.weights)],
    () => {
      saveError.value = ''
    },
  )
  watch([() => props.courseId, onlyCourseGrades], load, { immediate: true })
  return {
    ...settings,
    loading,
    loadError,
    assignments,
    students,
    keyword,
    onlyCourseGrades,
    saving,
    saveDisabled,
    saveStatus,
    exporting,
    visibleAssignments,
    finalColumnAssignment,
    tableRows,
    load,
    saveConfig,
    markAbsenceZero,
    exportExcel,
    redeemTickets,
    applyTickets,
  }
}
