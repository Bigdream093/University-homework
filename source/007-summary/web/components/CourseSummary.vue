<script setup>
import { ref } from 'vue'
import GradeWorkspace from '../../../006-grading/web/components/GradeWorkspace.vue'
import CourseGradeTable from './CourseGradeTable.vue'
import CourseGradeSettings from './CourseGradeSettings.vue'
import CourseGradeImport from './CourseGradeImport.vue'
import DownloadTaskPanel from '../../../_shared/web/shared/files/download/DownloadTaskPanel.vue'
import DownloadHistory from '../../../_shared/web/shared/files/download/DownloadHistory.vue'
import { useDownload } from '../../../_shared/web/shared/files/download/useDownload.js'
import { buildFileDownload } from '../../../_shared/web/shared/business/submissions/fileDownload.js'
import { useCourseSummary } from '../behaviors/useCourseSummary.js'
import { useSummaryWorkspace } from '../behaviors/useSummaryWorkspace.js'
const props = defineProps({
  courseId: { type: [String, Number], required: true },
  courseName: { type: String, default: '' },
  readonly: Boolean,
})
const downloadTask = useDownload()
const {
  previewing,
  previewError,
  previewNow,
  loading,
  loadError,
  load,
  assignments,
  students,
  draft,
  dirty,
  keyword,
  onlyCourseGrades,
  saving,
  saveDisabled,
  saveStatus,
  exporting,
  visibleAssignments,
  finalColumnAssignment,
  tableRows,
  finalCandidates,
  weightRows,
  weightSum,
  dailyTarget,
  weightsMatch,
  finalAssignment,
  distributeEvenly,
  saveConfig,
  markAbsenceZero,
  exportExcel,
  redeemTickets,
  applyTickets,
} = useCourseSummary(props, downloadTask)
const {
  workspace,
  workspaceRow,
  workspaceRows,
  workspaceAssignment,
  workspaceIntent,
  openWorkspace,
  navigateWorkspace,
  onMarked,
  onWorkspaceSaved: saveWorkspaceRow,
} = useSummaryWorkspace(students, assignments, redeemTickets, applyTickets, () => props.courseId)
async function onWorkspaceSaved(...args) {
  await saveWorkspaceRow(...args)
  await previewNow()
}
const showWeights = ref(false)
const showImport = ref(false)
function downloadWorkspaceFile(row, file) {
  downloadTask.start(buildFileDownload(row, file))
}
function updateWeight(id, value) {
  draft.weights[id] = value
}
</script>
<template>
  <div v-loading="loading">
    <el-alert v-if="loadError" :title="loadError" type="error" :closable="false" show-icon>
      <el-button @click="load">重新加载</el-button>
    </el-alert>
    <template v-else>
      <p v-if="previewing" class="hint">正在更新成绩预览…</p>
      <p v-if="previewError" role="alert">
        {{ previewError }} <el-button @click="previewNow()">重试预览</el-button>
      </p>
      <div class="toolbar summary-toolbar">
        <div class="config-group summary-config-row">
          <span class="label">期末作业</span>
          <el-select
            v-model="draft.final_assignment_id"
            clearable
            placeholder="请选择期末作业（必选）"
            style="width: 200px"
            :disabled="readonly"
          >
            <el-option
              v-for="assignment in finalCandidates"
              :key="assignment.id"
              :label="assignment.title"
              :value="assignment.id"
            />
          </el-select>
          <span class="label">平时占比</span>
          <el-input-number
            v-model="draft.daily_ratio"
            :min="0"
            :max="99.9"
            :precision="1"
            :step="5"
            :disabled="readonly"
            style="width: 136px"
          />
          <span class="hint">%</span>
          <span class="hint">期末 {{ draft.final_ratio }}%</span>
          <el-button :disabled="readonly" @click="showWeights = true">占比设置</el-button>
        </div>
        <div class="summary-action-row">
          <div class="config-group summary-filters">
            <el-input
              v-model="keyword"
              clearable
              placeholder="搜索学号或姓名"
              style="width: 220px"
            />
            <el-checkbox v-model="onlyCourseGrades">仅显示课程成绩</el-checkbox>
          </div>
          <div class="config-group summary-actions">
            <span class="hint" :class="{ unsaved: dirty && !readonly }" role="status">
              {{ saveStatus }}
            </span>
            <el-button
              type="primary"
              :disabled="saveDisabled"
              :loading="saving"
              @click="saveConfig()"
              >保存设置</el-button
            >
            <el-button :disabled="readonly || loading || saving" plain @click="showImport = true"
              >导入成绩表</el-button
            >
            <el-button :loading="exporting" :disabled="saving || loading" @click="exportExcel()"
              >导出成绩表</el-button
            >
            <DownloadHistory />
          </div>
        </div>
      </div>
      <CourseGradeTable
        :table-rows="tableRows"
        :visible-assignments="visibleAssignments"
        :final-column-assignment="finalColumnAssignment"
        :draft="draft"
        :readonly="readonly"
        @workspace="openWorkspace"
        @absence-zero="markAbsenceZero"
      />
      <CourseGradeSettings
        v-model="showWeights"
        :draft="draft"
        :weight-rows="weightRows"
        :weight-sum="weightSum"
        :daily-target="dailyTarget"
        :weights-match="weightsMatch"
        :final-assignment="finalAssignment"
        :readonly="readonly"
        @weight="updateWeight"
        @distribute="distributeEvenly"
      />
      <CourseGradeImport
        v-if="showImport"
        :key="courseId"
        v-model="showImport"
        :course-id="courseId"
        :course-name="courseName"
        :readonly="readonly"
        @imported="load"
      />
      <GradeWorkspace
        v-model="workspace"
        :row="workspaceRow"
        :rows="workspaceRows"
        :assignment="workspaceAssignment"
        :initial-intent="workspaceIntent"
        :readonly="readonly"
        @navigate="navigateWorkspace"
        @marked="onMarked"
        @saved="onWorkspaceSaved"
        @download-file="downloadWorkspaceFile"
      />
      <DownloadTaskPanel :download-task="downloadTask" />
    </template>
  </div>
</template>

<style scoped>
.summary-toolbar {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  flex-wrap: nowrap;
  gap: 8px;
  margin-bottom: 12px;
}
.config-group {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.summary-config-row {
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface-subtle);
}
.config-group .label {
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 600;
}
.summary-action-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.summary-filters,
.summary-actions {
  flex-wrap: wrap;
}
.unsaved {
  color: var(--color-warning-fg);
  font-size: 13px;
}
@media (max-width: 760px) {
  .summary-action-row {
    align-items: stretch;
    flex-direction: column;
  }
  .summary-actions {
    justify-content: flex-start;
  }
}
</style>
