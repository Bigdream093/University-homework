<script setup>
import SubmissionThumbnail from '../../../006-grading/web/components/SubmissionThumbnail.vue'
defineProps({
  tableRows: { type: Array, required: true },
  visibleAssignments: { type: Array, required: true },
  draft: { type: Object, required: true },
  readonly: Boolean,
})
const emit = defineEmits(['workspace', 'absence-zero'])
const formatScore = (value) =>
  value === null || value === undefined || !Number.isFinite(Number(value))
    ? '—'
    : Number(value).toFixed(1)

const workspaceLabel = (cell) =>
  ({ submitted: '评分', returned: '查看退回作业', graded: '查看评分' })[cell.status] || '查看作业'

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
      :width="visibleAssignments.length ? 130 : undefined"
      min-width="130"
      fixed="left"
    />
    <el-table-column
      prop="name"
      label="姓名"
      :width="visibleAssignments.length ? 100 : undefined"
      min-width="100"
      fixed="left"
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
      v-for="assignment in visibleAssignments"
      :key="assignment.id"
      :label="assignment.title"
      min-width="170"
      align="center"
    >
      <template #header>
        <div class="col-head">
          <span class="col-title">{{ assignment.title }}</span>
          <span class="col-tags">
            <el-tag
              v-if="assignment.id === Number(draft.final_assignment_id)"
              size="small"
              type="info"
              class="status-neutral"
              >期末</el-tag
            >
            <el-tag v-else size="small" type="info" class="status-neutral"
              >占比 {{ draft.weights?.[assignment.id] ?? 0 }}%</el-tag
            >
          </span>
        </div>
      </template>
      <template #default="{ row }">
        <template v-if="row.cells[assignment.id] && row.cells[assignment.id].id">
          <div class="cell-box">
            <el-button link type="primary" @click="openWorkspace(row, assignment)">{{
              workspaceLabel(row.cells[assignment.id])
            }}</el-button>
            <SubmissionThumbnail
              v-if="row.cells[assignment.id].previews?.length"
              :previews="row.cells[assignment.id].previews"
              :title="`${row.name} · ${assignment.title}`"
            />
            <div v-if="row.cells[assignment.id].status === 'graded'" class="score">
              {{ formatScore(row.cells[assignment.id].score) }} 分
              <span v-if="row.cells[assignment.id].is_late" class="late-mark">迟</span>
            </div>
            <div
              v-else
              class="cell-sub hint"
              :class="
                row.cells[assignment.id].status === 'returned' ? 'cell-returned' : 'cell-submitted'
              "
            >
              {{ row.cells[assignment.id].status === 'returned' ? '等待学生修改' : '待批改' }}
            </div>
            <div
              v-if="row.cells[assignment.id].group_name"
              class="cell-sub hint"
              :title="
                (row.cells[assignment.id].members || [])
                  .map((member) => member.name + '（' + member.username + '）')
                  .join('、')
              "
            >
              {{ row.cells[assignment.id].group_name }}
            </div>
          </div>
        </template>
        <span v-else-if="row.cells[assignment.id]?.absence_graded" class="score">已记 0 分</span>
        <div v-else class="cell-box hint">
          <span>{{ row.cells[assignment.id]?.not_assigned ? '未安排' : '未交' }}</span>
          <el-button
            v-if="!readonly"
            link
            type="primary"
            @click="emit('absence-zero', row, assignment)"
          >
            确认记 0 分
          </el-button>
        </div>
      </template>
    </el-table-column>
    <el-table-column label="平时成绩" min-width="100" fixed="right" align="center">
      <template #default="{ row }">
        <b>{{ formatScore(row.live.daily) }}</b>
        <div v-if="row.live.dailyProvisional" class="hint">暂算</div>
      </template>
    </el-table-column>
    <el-table-column label="期末成绩" min-width="100" fixed="right" align="center">
      <template #default="{ row }"
        ><b>{{ formatScore(row.live.final) }}</b></template
      >
    </el-table-column>
    <el-table-column
      label="总成绩"
      min-width="100"
      fixed="right"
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
.summary-table {
  width: 100%;
}
.summary-table :deep(.el-table__header-wrapper th.el-table__cell) {
  background: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font-weight: 600;
}
.summary-table :deep(.el-table__body td.el-table__cell) {
  padding-top: 6px;
  padding-bottom: 6px;
}
.summary-table :deep(.el-table__body tr:hover > td.el-table__cell) {
  background: var(--color-surface-subtle);
}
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
}
.col-tags {
  display: flex;
  gap: 4px;
}
.cell-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 4px 0;
}
.cell-returned {
  color: var(--color-warning-fg);
}
.cell-submitted {
  color: var(--color-info-fg);
}
.score {
  color: var(--color-text);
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
.cell-sub {
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.total {
  color: var(--color-primary);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}
</style>
