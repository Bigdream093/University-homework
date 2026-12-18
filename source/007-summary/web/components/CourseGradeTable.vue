<script setup>
import { computed, ref, onScopeDispose } from 'vue'
import SubmissionThumbnail from '../../../006-grading/web/components/SubmissionThumbnail.vue'
const props = defineProps({
  tableRows: { type: Array, required: true },
  visibleAssignments: { type: Array, required: true },
  finalColumnAssignment: { type: Object, default: null },
  draft: { type: Object, required: true },
  readonly: Boolean,
})
const hasAssignmentColumns = computed(() =>
  Boolean(props.visibleAssignments.length || props.finalColumnAssignment),
)
const scoreColumns = computed(() => [
  ...props.visibleAssignments.map((assignment) => ({
    key: assignment.id,
    label: assignment.title,
    assignment,
    kind: 'assignment',
  })),
  { key: 'daily', label: '平时成绩', kind: 'daily' },
  { key: 'final', label: '期末成绩', assignment: props.finalColumnAssignment, kind: 'final' },
])
const narrowScreen = globalThis.matchMedia?.('(max-width: 760px)')
const narrow = ref(narrowScreen?.matches ?? false)
function resize(event) {
  narrow.value = event.matches
}
narrowScreen?.addEventListener('change', resize)
onScopeDispose(() => narrowScreen?.removeEventListener('change', resize))
const emit = defineEmits(['workspace', 'absence-zero'])
const formatScore = (value) =>
  value === null || value === undefined || !Number.isFinite(Number(value))
    ? '—'
    : Number(value).toFixed(1)

function cellLabel(cell, score) {
  if (cell.status === 'graded') return formatScore(score)
  return cell.status === 'returned' ? '已退回' : '待批改'
}
function groupTitle(cell) {
  if (!cell.group_name) return undefined
  return [
    cell.group_name,
    ...(cell.members || []).map((m) => m.name + '（' + m.username + '）'),
  ].join(' · ')
}
function openWorkspace(row, assignment) {
  const cell = row.cells[assignment.id]
  emit('workspace', row, assignment, cell.status === 'submitted' ? 'grade' : 'view')
}
</script>
<template>
  <el-table :data="tableRows" stripe size="default" class="summary-table">
    <el-table-column
      prop="username"
      label="学号"
      :width="hasAssignmentColumns ? 110 : undefined"
      min-width="110"
      show-overflow-tooltip
      :fixed="narrow || !hasAssignmentColumns ? false : 'left'"
    />
    <el-table-column
      prop="name"
      label="姓名"
      :width="hasAssignmentColumns ? 84 : undefined"
      min-width="84"
      show-overflow-tooltip
      :fixed="hasAssignmentColumns ? 'left' : false"
    >
      <template #default="{ row }">
        {{ row.name }}
        <el-tag
          v-if="row.status !== 'active'"
          size="small"
          type="info"
          class="status-neutral"
          style="margin-left: 4px"
          >停用</el-tag
        >
      </template>
    </el-table-column>
    <el-table-column
      v-for="{ key, label, assignment, kind } in scoreColumns"
      :key="key"
      :label="label"
      :width="!assignment && hasAssignmentColumns ? 80 : undefined"
      :min-width="assignment ? 110 : 80"
      align="center"
    >
      <template v-if="assignment" #header>
        <div class="col-head">
          <span v-if="kind === 'final'" class="col-title">{{ label }}</span>
          <span class="col-title" :title="assignment.title">{{ assignment.title }}</span>
          <span class="col-tags">
            <el-tag size="small" type="info" class="status-neutral"
              >{{
                kind === 'final' ? draft.final_ratio : (draft.weights?.[assignment.id] ?? 0)
              }}%</el-tag
            >
          </span>
        </div>
      </template>
      <template #default="{ row }">
        <template v-if="kind === 'daily'">
          <b>{{ formatScore(row.live.daily) }}</b>
          <div v-if="row.live.dailyProvisional" class="hint">暂算</div>
        </template>
        <b v-else-if="!assignment">{{ formatScore(row.live.final) }}</b>
        <template v-else-if="row.cells[assignment.id]?.id">
          <div class="cell-box" :title="groupTitle(row.cells[assignment.id])">
            <el-button
              link
              :type="row.cells[assignment.id].status === 'graded' ? 'primary' : 'warning'"
              class="grade-entry"
              @click="openWorkspace(row, assignment)"
              >{{
                cellLabel(
                  row.cells[assignment.id],
                  kind === 'final' ? row.live.final : row.cells[assignment.id].score,
                )
              }}</el-button
            >
            <span v-if="row.cells[assignment.id].is_late" class="late-mark">迟</span>
            <SubmissionThumbnail
              v-if="row.cells[assignment.id].previews?.length"
              :previews="row.cells[assignment.id].previews"
              :title="`${row.name} · ${assignment.title}`"
            />
          </div>
        </template>
        <span
          v-else-if="row.cells[assignment.id]?.absence_graded"
          title="缺交已确认记零"
          class="score"
          >0.0</span
        >
        <span v-else-if="readonly" class="hint">{{
          row.cells[assignment.id]?.not_assigned ? '未安排' : '未交'
        }}</span>
        <el-button
          v-else
          link
          type="danger"
          title="确认记 0 分"
          @click="emit('absence-zero', row, assignment)"
          >{{ row.cells[assignment.id]?.not_assigned ? '未安排' : '未交' }}</el-button
        >
      </template>
    </el-table-column>
    <el-table-column
      label="总成绩"
      :width="hasAssignmentColumns ? 82 : undefined"
      min-width="82"
      :fixed="narrow || !hasAssignmentColumns ? false : 'right'"
      align="center"
      class-name="total-score-cell"
      label-class-name="total-score-header"
    >
      <template #default="{ row }"
        ><b class="total">{{
          row.live.totalPending ? '待定' : formatScore(row.live.total)
        }}</b></template
      >
    </el-table-column>
    <template #empty>
      <div class="empty">课程里还没有学生或作业。</div>
    </template>
  </el-table>
</template>
<style scoped>
.summary-table :deep(.el-table__body td.total-score-cell) {
  background: var(--color-surface-subtle);
}
.summary-table :deep(.el-table__header th.total-score-header) {
  background: var(--color-primary-soft);
  color: var(--color-primary);
}
.col-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: center;
}
.col-title {
  font-weight: 600;
  line-height: 1.3;
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.col-tags {
  display: flex;
  gap: 4px;
}
.cell-box {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 4px;
}
.grade-entry,
.score {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.late-mark {
  margin-left: 4px;
  font-size: 11px;
  color: var(--color-danger-fg);
  border: 1px solid var(--color-danger-fg);
  border-radius: 4px;
  padding: 0 3px;
  font-weight: 400;
}
.summary-table :deep(.submission-preview-label) {
  display: none;
}
.summary-table :deep(.submission-preview img) {
  width: 52px;
  height: 38px;
}

.cell-box :deep(.submission-preview) {
  flex-basis: 100%;
}

.total {
  color: var(--color-primary);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}
</style>
