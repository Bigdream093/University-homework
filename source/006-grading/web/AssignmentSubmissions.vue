<script setup>
import { computed, h, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import SubmissionTable from './components/SubmissionTable.vue'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { buildGradingItem } from './gradingApi.js'
import { useSubmissionList } from './behaviors/useSubmissionList.js'
import { useAssignmentDownloads } from './behaviors/useAssignmentDownloads.js'
import ExtensionsPanel from '../../_shared/web/shared/business/deadlines/ExtensionsPanel.vue'
import GroupSnapshot from '../../_shared/web/shared/business/groups/GroupSnapshot.vue'
import GradeWorkspace from './components/GradeWorkspace.vue'
import DownloadTaskPanel from '../../_shared/web/shared/files/download/DownloadTaskPanel.vue'
import { isDialogDismissal } from '../../_shared/web/shared/ui/interaction/dialog.js'
const route = useRoute(),
  router = useRouter()
const {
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
  showPage,
  matchingRows,
  findNextPending,
  loadPageData,
  refreshPreviewTickets,
} = useSubmissionList(route)
const { downloadTask, downloadFile, downloadAssignmentZip } = useAssignmentDownloads(
  route,
  assignment,
)
const workspace = ref(false),
  workspaceRow = ref(null),
  workspaceIntent = ref('grade')
const countsTowardGrade = computed(() => Number(assignment.value.counts_toward_grade ?? 1) === 1)
const selectedRows = ref([])
const table = ref(null)
async function selectAllMatches() {
  try {
    const rows = await matchingRows(filter.value)
    table.value?.selectRows(rows)
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
function exportExcellent() {
  return downloadTask.start({
    endpoint: window.mohenDesktop?.supportsSelectedDownload
      ? '/api/assignments/' + route.params.id + '/excellent-list'
      : undefined,
    ticket: { kind: 'excellent-list', id: Number(route.params.id) },
    fileName: assignment.value.title + '-优秀作业名单.xlsx',
  })
}
function marked(row, value) {
  if (row !== workspaceRow.value) return
  row.excellent = value
  const match = allRows.value.find((r) => r.api_base === row.api_base)
  if (match) match.excellent = value
  counts.value.excellent = Math.max(0, (counts.value.excellent || 0) + (value ? 1 : -1))
}
watch(workspace, (visible) => {
  if (!visible && filter.value === 'excellent') loadPageData()
})

const submittedSelection = computed(() =>
  selectedRows.value.filter((row) => row.id && row.status === 'submitted'),
)
async function openGrading(row, intent = 'grade') {
  const assignmentId = route.params.id
  await refreshPreviewTickets(row)
  if (String(route.params.id) !== String(assignmentId)) return
  workspaceRow.value = allRows.value.find((candidate) => candidate.api_base === row.api_base) || row
  workspaceIntent.value = intent
  workspace.value = true
}
async function navigate(row, direction) {
  if (row) return openGrading(row)
  const target = page.value + direction
  if (target < 1 || (target - 1) * pageSize.value >= total.value) return
  await showPage(target)
  if (loadError.value) return
  const next = allRows.value.at(direction > 0 ? 0 : -1)
  if (next?.id && workspace.value) await openGrading(next)
}
async function onWorkspaceSaved(row, advance, nextRow) {
  const assignmentId = route.params.id
  await loadPageData()
  if (route.params.id !== assignmentId) return
  table.value?.clear()
  if (advance) {
    let next = nextRow && allRows.value.find((r) => r.id === nextRow.id && r.status === 'submitted')
    if (!next) {
      try {
        next = await findNextPending(row)
      } catch (error) {
        workspace.value = false
        return ElMessage.error(`已保存本份作业，但未能载入下一份：${messageOf(error)}`)
      }
    }
    if (next) {
      if (!workspace.value || route.params.id !== assignmentId) return
      await refreshPreviewTickets(next)
      if (route.params.id !== assignmentId) return
      workspaceRow.value =
        allRows.value.find((candidate) => candidate.api_base === next.api_base) || next
      workspaceIntent.value = 'grade'
      workspace.value = true
    } else if (route.params.id === assignmentId) {
      ElMessage.success('当前筛选范围内的作业已批改完成')
      workspace.value = false
    }
  } else if (workspace.value || row?.api_base) {
    const fresh = allRows.value.find((candidate) => candidate.api_base === row.api_base)
    if (fresh) workspaceRow.value = fresh
  }
}

async function sendBatchReturn(rows, returnedReason) {
  const assignmentId = route.params.id
  try {
    const { data } = await api.post(`/assignments/${assignmentId}/batch-return`, {
      items: rows.map(buildGradingItem),
      returned_reason: returnedReason,
    })
    if (route.params.id !== assignmentId) return
    const details = data.results.map((result) => {
      const row = rows.find(
        (candidate) => candidate.id === result.id && candidate.kind === result.kind,
      )
      const name = row?.name || row?.username || '记录'
      return { ...result, label: `${name}：${result.success ? '成功' : '失败'}，${result.message}` }
    })
    await ElMessageBox.alert(
      h(
        'div',
        { class: 'batch-result-list' },
        details.map((result) =>
          h(
            'p',
            { class: result.success ? 'batch-result-ok' : 'batch-result-error' },
            result.label,
          ),
        ),
      ),
      `批量操作完成：成功 ${data.success_count} 条，失败 ${data.failure_count} 条`,
      { confirmButtonText: '完成', customClass: 'batch-result-dialog' },
    )
    if (route.params.id === assignmentId) {
      await loadPageData()
      table.value?.clear()
      selectedRows.value = []
    }
  } catch (error) {
    if (route.params.id === assignmentId && !isDialogDismissal(error))
      ElMessage.error(messageOf(error))
  }
}

async function batchReturn() {
  const assignmentId = route.params.id
  const rows = submittedSelection.value.slice()
  if (!rows.length) return
  try {
    const { value } = await ElMessageBox.prompt(
      `将退回选中的 ${rows.length} 份已提交作业。`,
      '批量退回',
      { inputType: 'textarea', inputPlaceholder: '填写退回原因' },
    )
    if (route.params.id !== assignmentId) return
    if (!String(value || '').trim()) {
      ElMessage.warning('请填写退回原因')
      return
    }
    await sendBatchReturn(rows, value)
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  }
}

watch(
  () => route.params.id,
  () => {
    selectedRows.value = []
    workspace.value = false
    workspaceRow.value = null
    loadPageData()
  },
)
watch([filter, lateOnly, keyword], () => {
  table.value?.clear()
  selectedRows.value = []
})
watch(
  () => [route.query?.review, allRows.value],
  async () => {
    const reviewId = Number(route.query?.review)
    if (!reviewId) return
    const kind = route.query?.review_kind === 'group' ? 'group' : 'individual'
    const row = allRows.value.find(
      (candidate) => candidate.id === reviewId && candidate.kind === kind,
    )
    if (!row) return
    openGrading(row, 'grade')
    const query = { ...(route.query || {}) }
    delete query.review
    delete query.review_kind
    await router.replace({ query })
  },
)
onMounted(loadPageData)
</script>
<template>
  <div class="data-page">
    <div class="page-head">
      <div>
        <el-button text @click="router.push(`/teacher/courses/${assignment.course_id || ''}`)"
          >← 返回课程</el-button
        >
        <h1>{{ assignment.title || '提交管理' }}</h1>
        <p>截止 {{ assignment.deadline || '不限' }}</p>
      </div>
      <div class="assignment-actions">
        <el-button
          :disabled="!selectedRows.length || !!loadError"
          @click="downloadAssignmentZip(selectedRows)"
          >一键下载选中作业{{
            selectedRows.length ? '（' + selectedRows.length + '）' : ''
          }}</el-button
        >
        <el-button type="primary" @click="downloadAssignmentZip()"> 一键下载全部作业 </el-button>
      </div>
    </div>

    <el-alert
      v-if="stats.unsubmitted > 0"
      :title="`还有 ${stats.unsubmitted} ${assignment.work_mode === 'group' ? '组' : '名学生'}未提交`"
      type="warning"
      show-icon
      :closable="false"
      style="margin-bottom: 18px"
    />

    <p v-if="assignment.work_mode === 'group'" class="hint">
      成员覆盖：{{
        allRows.reduce((sum, submissionRow) => sum + (submissionRow.members?.length || 0), 0)
      }}人。以下提交统计以组为单位。
    </p>
    <el-alert
      v-if="loadError"
      :title="loadError"
      type="error"
      show-icon
      :closable="false"
      style="margin-bottom: 18px"
      ><el-button @click="loadPageData">重新加载</el-button></el-alert
    >
    <div v-if="!loadError" class="stat-strip">
      <div class="stat">
        <b>{{ stats.all }}</b
        ><span>{{ assignment.work_mode === 'group' ? '应交组数' : '应交人数' }}</span>
      </div>
      <div class="stat">
        <b>{{ stats.submitted }}</b
        ><span>已提交</span>
      </div>
      <div class="stat">
        <b>{{ stats.unsubmitted }}</b
        ><span>未提交</span>
      </div>
      <div class="stat">
        <b>{{ stats.graded }}</b
        ><span>{{ countsTowardGrade ? '已评分' : '已阅' }}</span>
      </div>
    </div>

    <div v-if="!loadError" class="panel">
      <div class="toolbar">
        <el-radio-group v-model="filter">
          <el-radio-button value="unsubmitted">未交（{{ counts.unsubmitted }}）</el-radio-button>
          <el-radio-button value="submitted">待批改（{{ counts.submitted }}）</el-radio-button>
          <el-radio-button value="returned">已退回（{{ counts.returned }}）</el-radio-button>
          <el-radio-button value="graded"
            >{{ countsTowardGrade ? '已经评分' : '已阅' }}（{{ counts.graded }}）</el-radio-button
          >
          <el-radio-button value="all">全部提交</el-radio-button>
          <el-radio-button value="excellent">★ 优秀（{{ counts.excellent || 0 }}）</el-radio-button>
        </el-radio-group>
        <el-checkbox v-model="lateOnly" v-if="['submitted', 'graded'].includes(filter)">
          只看迟交
        </el-checkbox>
        <el-input v-model="keyword" clearable placeholder="搜索学号或姓名" style="width: 220px" />
      </div>

      <div class="toolbar batch-toolbar">
        <span class="hint">已选 {{ selectedRows.length }} 条</span>
        <el-button
          v-if="filter === 'excellent' && counts.excellent"
          link
          type="primary"
          @click="exportExcellent"
          >导出优秀名单</el-button
        >
        <el-button
          v-if="filter !== 'unsubmitted' && total > pageSize"
          link
          @click="selectAllMatches"
          >跨页全选</el-button
        >
        <el-button v-if="selectedRows.length" link @click="table.clear()">清空选择</el-button>
        <el-button
          v-if="assignment.course_status !== 'archived'"
          type="warning"
          :disabled="!submittedSelection.length"
          @click="batchReturn"
          >退回（{{ submittedSelection.length }}）</el-button
        >
      </div>

      <SubmissionTable
        ref="table"
        :key="route.params.id"
        :rows="allRows"
        :assignment="assignment"
        @download-file="downloadFile"
        @workspace="openGrading"
        @selection-change="(selection) => (selectedRows = selection)"
      />
      <el-pagination
        v-if="total > 0"
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :page-sizes="[25, 50, 100]"
        :total="total"
        background
        layout="total, sizes, prev, pager, next, jumper"
        style="justify-content: flex-end; margin-top: 14px"
      />
    </div>

    <GroupSnapshot
      v-if="assignment.work_mode === 'group'"
      :key="`groups-${route.params.id}`"
      :assignment="assignment"
      :readonly="assignment.course_status === 'archived'"
    />
    <ExtensionsPanel
      :key="`extensions-${route.params.id}`"
      :assignment-id="route.params.id"
      :readonly="assignment.course_status === 'archived' || assignment.status !== 'published'"
      @changed="loadPageData"
    />
    <DownloadTaskPanel :download-task="downloadTask" />
    <GradeWorkspace
      v-model="workspace"
      :row="workspaceRow"
      :rows="allRows.filter((row) => row.id)"
      :assignment="assignment"
      :initial-intent="workspaceIntent"
      :readonly="assignment.course_status === 'archived'"
      :progress="stats"
      :offset="(page - 1) * pageSize"
      :total="total"
      @marked="marked"
      @navigate="navigate"
      @saved="onWorkspaceSaved"
      @download-file="downloadFile"
    />
  </div>
</template>

<style scoped>
.batch-toolbar {
  margin: 10px 0;
  justify-content: flex-end;
}
</style>
