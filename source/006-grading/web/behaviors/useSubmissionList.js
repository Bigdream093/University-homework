import { nextTick, onScopeDispose, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import { applyPreviewTicket } from '../../../_shared/web/shared/files/preview/images.js'
import { validateSubmissionPage } from '../listContract.js'
import { createDebouncedTask } from '../../../_shared/web/shared/ui/interaction/debounce.js'

const filters = new Set(['excellent', 'all', 'unsubmitted', 'submitted', 'returned', 'graded'])
const emptyCounts = {
  all: 0,
  unsubmitted: 0,
  submitted: 0,
  late: 0,
  returned: 0,
  graded: 0,
  missingPreview: 0,
}
const emptyStats = { all: 0, submitted: 0, unsubmitted: 0, graded: 0 }

export function useSubmissionList(route) {
  const lateRoute = route.query.filter === 'late',
    requestedLateOnly = lateRoute || route.query.late === '1' || route.query.late === 'true',
    initialFilter = lateRoute
      ? 'submitted'
      : filters.has(route.query.filter)
        ? route.query.filter
        : requestedLateOnly
          ? 'submitted'
          : 'unsubmitted'
  const assignment = ref({}),
    allRows = ref([]),
    filter = ref(initialFilter),
    lateOnly = ref(requestedLateOnly && ['submitted', 'graded'].includes(initialFilter)),
    keyword = ref(String(route.query.keyword || '')),
    page = ref(1),
    pageSize = ref(50),
    total = ref(0),
    loadError = ref(''),
    counts = ref({ ...emptyCounts }),
    stats = ref({ ...emptyStats })
  let loadSequence = 0,
    detailSequence = 0,
    activeAssignmentId,
    searchPending = false,
    syncingPage = false,
    disposed = false
  const searchTask = createDebouncedTask(250)

  async function redeemPreviewTickets(
    sequence,
    previews = allRows.value.flatMap((row) => row.previews || []),
  ) {
    if (!previews.length) return
    previews.forEach((preview) => {
      preview.ticketPending = true
      preview.ticketUnavailable = false
    })
    const ids = [...new Set(previews.map((preview) => Number(preview.id)).filter(Boolean))]
    if (!ids.length) {
      previews.forEach((preview) => {
        preview.ticketUnavailable = true
        preview.ticketPending = false
      })
      return
    }
    const batches = Array.from({ length: Math.ceil(ids.length / 200) }, (_, index) =>
      ids.slice(index * 200, (index + 1) * 200),
    )
    await Promise.all(
      batches.map(async (batch) => {
        if (sequence !== loadSequence) return
        const included = new Set(batch)
        try {
          const { data } = await api.post('/previews/view-ticket', { ids: batch })
          if (sequence !== loadSequence) return
          for (const preview of previews) {
            if (!included.has(Number(preview.id))) continue
            const ticket = data.tickets?.[preview.id]
            applyPreviewTicket(preview, ticket)
            preview.ticketUnavailable = !ticket
            preview.ticketPending = false
          }
        } catch {
          /* 一批凭证失败只影响本批图片，其他批次可继续显示。 */
          if (sequence !== loadSequence) return
          for (const preview of previews) {
            if (!included.has(Number(preview.id))) continue
            preview.ticketUnavailable = true
            preview.ticketPending = false
          }
        }
      }),
    )
  }

  async function loadSubmissions() {
    if (disposed) return
    const sequence = ++loadSequence,
      assignmentId = route.params.id,
      params = {
        page: page.value,
        page_size: pageSize.value,
        status: filter.value,
        late: lateOnly.value ? 1 : undefined,
        keyword: keyword.value.trim() || undefined,
      }
    try {
      const endpoint = `/assignments/${assignmentId}/submissions`
      const { data } = await api.get(endpoint, { params })
      if (sequence !== loadSequence || String(route.params.id) !== String(assignmentId)) return
      const result = validateSubmissionPage(data)
      const last = Math.max(1, Math.ceil(result.total / result.page_size))
      if (result.page > last) {
        syncingPage = true
        page.value = last
        syncingPage = false
        return loadSubmissions()
      }
      allRows.value = result.rows
      total.value = result.total
      syncingPage = true
      page.value = result.page
      pageSize.value = result.page_size
      syncingPage = false
      counts.value = result.counts
      stats.value = result.stats
      loadError.value = ''
      await redeemPreviewTickets(sequence)
    } catch (error) {
      if (sequence === loadSequence && String(route.params.id) === String(assignmentId)) {
        loadError.value = messageOf(error)
        ElMessage.error(loadError.value)
      }
    }
  }

  async function loadPageData() {
    if (disposed) return
    const assignmentId = String(route.params.id)
    const sequence = ++detailSequence
    if (activeAssignmentId !== assignmentId) {
      activeAssignmentId = assignmentId
      loadSequence++
      searchTask.cancel()
      searchPending = false
      assignment.value = {}
      allRows.value = []
      counts.value = { ...emptyCounts }
      stats.value = { ...emptyStats }
      total.value = 0
      loadError.value = ''
      syncingPage = true
      page.value = 1
      syncingPage = false
    }
    const isCurrent = () =>
      !disposed && sequence === detailSequence && String(route.params.id) === assignmentId
    try {
      const { data } = await api.get(`/assignments/${assignmentId}`)
      if (!isCurrent()) return
      assignment.value = data
      await loadSubmissions()
    } catch (error) {
      if (!isCurrent()) return
      loadError.value = messageOf(error)
      ElMessage.error(loadError.value)
    }
  }

  function refreshPreviewTickets(row) {
    const previews = row?.previews || []
    return redeemPreviewTickets(loadSequence, previews)
  }

  async function showPage(target) {
    syncingPage = true
    page.value = target
    syncingPage = false
    await loadSubmissions()
  }
  async function matchingRows(status) {
    const search = keyword.value.trim()
    const late = lateOnly.value
    const initial = filter.value
    const assignmentId = String(route.params.id)
    const candidates = []
    let currentPage = 1,
      pageCount = 1
    while (currentPage <= pageCount) {
      const { data } = await api.get(`/assignments/${assignmentId}/submissions`, {
        params: {
          status,
          page: currentPage,
          page_size: 200,
          ...(search ? { keyword: search } : {}),
          ...(late ? { late: 1 } : {}),
        },
      })
      const result = validateSubmissionPage(data)
      candidates.push(...result.rows.filter((row) => !row.is_test_student))
      pageCount = Math.ceil(result.total / result.page_size)
      currentPage += 1
    }
    if (
      String(route.params.id) !== assignmentId ||
      initial !== filter.value ||
      search !== keyword.value.trim() ||
      late !== lateOnly.value
    )
      return []
    return candidates
  }
  async function findNextPending(currentRow) {
    const rows = await matchingRows(
      ['excellent', 'all'].includes(filter.value) ? filter.value : 'submitted',
    )
    const candidates = rows.filter((r) => r.status === 'submitted' && r.id !== currentRow.id)
    const currentSubmittedAt = String(currentRow?.submitted_at || '')
    candidates.sort((left, right) =>
      String(left.submitted_at || '').localeCompare(String(right.submitted_at || '')),
    )
    const next =
      candidates.find((row) => {
        const submittedAt = String(row.submitted_at || '')
        return currentSubmittedAt && submittedAt > currentSubmittedAt
      }) ||
      candidates[0] ||
      null
    if (next) {
      const target = Math.floor(rows.indexOf(next) / pageSize.value) + 1
      if (target !== page.value) await showPage(target)
    }
    return next
  }

  watch(
    [filter, lateOnly, keyword, page, pageSize],
    ([status, late, search, , size], [oldStatus, oldLate, oldSearch, , oldSize]) => {
      if (syncingPage || disposed) return
      searchPending ||= search !== oldSearch
      if (!['submitted', 'graded'].includes(status) && late) {
        lateOnly.value = false
        return
      }
      if (
        page.value !== 1 &&
        (status !== oldStatus || late !== oldLate || search !== oldSearch || size !== oldSize)
      ) {
        page.value = 1
        return
      }
      searchTask.cancel()
      const sequence = ++loadSequence
      const refresh = () => {
        if (disposed || sequence !== loadSequence) return
        searchPending = false
        loadSubmissions()
      }
      if (searchPending) searchTask.schedule(refresh)
      else nextTick(refresh)
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => {
    disposed = true
    loadSequence += 1
    searchTask.cancel()
  })

  return {
    assignment,
    allRows,
    filter,
    lateOnly,
    keyword,
    loadError,
    counts,
    stats,
    page,
    pageSize,
    total,
    loadPageData,
    loadSubmissions,
    refreshPreviewTickets,
    showPage,
    matchingRows,
    findNextPending,
  }
}
