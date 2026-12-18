<script setup>
import { clientPolicy } from '../../_shared/web/shared/base/api/apiRequest.js'
import RichTextContent from '../../_shared/web/shared/ui/content/RichTextContent.vue'
import StudentDeadlineCard from '../../_shared/web/shared/business/deadlines/StudentDeadlineCard.vue'
import StudentSubmissionStatus from './components/StudentSubmissionStatus.vue'
import GroupMemberList from '../../_shared/web/shared/business/groups/GroupMemberList.vue'
import StudentSubmissionEditor from './components/StudentSubmissionEditor.vue'
import StudentSubmissionReceipt from './components/StudentSubmissionReceipt.vue'
import LoadErrorRetry from '../../_shared/web/shared/ui/list/LoadErrorRetry.vue'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import SubmissionRecords from './components/SubmissionRecords.vue'
import DownloadTaskPanel from '../../_shared/web/shared/files/download/DownloadTaskPanel.vue'
import ExtensionsPanel from '../../_shared/web/shared/business/deadlines/ExtensionsPanel.vue'
import { useChunkUpload } from '../../_shared/web/shared/files/upload/useChunkUpload.js'
import { useDownload } from '../../_shared/web/shared/files/download/useDownload.js'
import { getDeadlineState } from '../../_shared/web/shared/base/time/deadline.js'
import { useServerClock } from '../../_shared/web/shared/base/time/useServerClock.js'
import { useSubmitGuard } from './behaviors/useSubmitGuard.js'
import { useSubmitDraft } from './behaviors/useSubmitDraft.js'
import { useSubmitPolicy } from './behaviors/useSubmitPolicy.js'
import { useSubmitFlow } from './behaviors/useSubmitFlow.js'
import { useSubmitPage } from './behaviors/useSubmitPage.js'
import { buildChecklist, checkFile } from './submitRules.js'

const route = useRoute()
const router = useRouter()
const assignment = ref({})
const context = ref({})
const upload = useChunkUpload()
const downloadTask = useDownload()
const {
  busy: uploadBusy,
  percent: uploadPercent,
  state: uploadState,
  phase: uploadPhase,
  canPause: uploadCanPause,
  canCancel: uploadCanCancel,
  loaded: uploadLoaded,
  total: uploadTotal,
} = upload
const canSubmit = computed(() => Boolean(context.value.can_submit))
const submission = ref(null)
const content = ref('')
const answerValues = ref({})
const questions = computed(() => assignment.value.required_questions || [])
const answers = computed(() => answerValues.value)
const pageLoading = ref(true)
const pageLoaded = ref(false)
const pageError = ref('')
const submissionState = ref({ kind: 'idle' })
const submissionUncertain = computed(() => submissionState.value.kind === 'uncertain')
const editingSubmission = ref(true)
const requestReference = ref('')
const submissionLocked = ref(false)
const confirming = ref(false)
const recordsRef = ref(null)
const file = ref(null)
const loading = ref(false)
const { currentTime, syncServerTime } = useServerClock()
const submissionDraft = useSubmitDraft({
  assignmentId: () => route.params.id,
  content,
  answerValues,
  questions,
})
const { contentBaseline, draftStatus } = submissionDraft
const designatedSubmitter = computed(() => {
  const id = context.value.group?.submitter_id
  return id
    ? context.value.members?.find((member) => Number(member.student_id) === Number(id))
    : null
})
const saveDraft = submissionDraft.saveDraft
const setRequiredAnswer = submissionDraft.setRequiredAnswer

const deadline = computed(() =>
  getDeadlineState(context.value.effective_deadline, currentTime.value),
)
const serverLate = ref(null)
const { refreshPolicy, failureCategory } = useSubmitPolicy({
  assignmentId: () => route.params.id,
  context,
  serverLate,
  syncServerTime,
})
let resetSubmissionIntent = () => {}
let restoreSubmissionRecovery = () => {}
const { load } = useSubmitPage({
  assignmentId: () => route.params.id,
  assignment,
  context,
  submission,
  content,
  answerValues,
  editingSubmission,
  pageLoading,
  pageLoaded,
  pageError,
  submissionState,
  requestReference,
  serverLate,
  file,
  submissionDraft,
  syncServerTime,
  resetIntent: () => resetSubmissionIntent(),
  restoreRecovery: () => restoreSubmissionRecovery(),
  hasUnsavedWork,
  canSyncGroup: () =>
    !submissionLocked.value &&
    !uploadBusy.value &&
    submissionState.value.kind === 'idle' &&
    !receiptDialog.value,
})
watch(
  currentTime,
  () => {
    if (serverLate.value === false && deadline.value.kind === 'late') serverLate.value = null
  },
  { flush: 'sync' },
)
const deadlineView = computed(() => {
  if (serverLate.value === true) return { ...deadline.value, kind: 'late' }
  if (serverLate.value === false && deadline.value.kind === 'late')
    return {
      ...deadline.value,
      kind: 'normal',
      text: `截止：${context.value.effective_deadline}`,
    }
  return deadline.value
})
const submissionStateTitle = computed(
  () =>
    ({
      uncertain: '提交结果待确认',
      conflict: '提交状态冲突',
      failed: '提交未完成',
    })[submissionState.value.kind] || '',
)
const showDeadlineReminder = computed(
  () =>
    pageLoaded.value &&
    !submissionUncertain.value &&
    !context.value.not_assigned &&
    assignment.value.status === 'published' &&
    assignment.value.course_status !== 'archived' &&
    (!submission.value || editingSubmission.value || submission.value.status === 'returned'),
)
const submissionBlockReason = computed(() => {
  if (context.value.not_assigned) return '本次作业未安排你参与。'
  if (assignment.value.course_status === 'archived') return '课程已归档，只能查看提交记录。'
  if (assignment.value.status !== 'published') return '作业已关闭，暂时不能提交修改。'
  if (submission.value?.status === 'graded') return '作业已完成批改，提交已完成。'
  if (
    context.value.group &&
    !canSubmit.value &&
    !submission.value?.can_submit &&
    assignment.value.group_submit_policy !== 'any'
  )
    return '本组由指定成员提交，你可以查看本组提交历史。'
  if (submission.value?.status === 'submitted')
    return '已达到允许的自行重交次数；如需修改请联系老师退回。'
  return '当前账号暂时没有提交权限。'
})
const fileSizeLabel = computed(() => {
  const mb = assignment.value.max_file_mb || clientPolicy.defaultAssignmentFileMaxMb
  return mb === 1024 ? '1 GB' : `${mb} MB`
})
// 作业级后缀名限制：如 ['dwg','zip']；为空表示不限制。
const allowedExtensions = computed(() =>
  String(assignment.value.allowed_extensions || '')
    .split(',')
    .filter(Boolean),
)
const extensionLabel = computed(() =>
  allowedExtensions.value.map((extension) => '.' + extension).join('、'),
)
const acceptAttribute = computed(() =>
  allowedExtensions.value.length
    ? allowedExtensions.value.map((extension) => '.' + extension).join(',')
    : null,
)
const editorConstraints = computed(() => ({
  accept: acceptAttribute.value,
  allowedExtensions: allowedExtensions.value,
  extensionLabel: extensionLabel.value,
  fileSizeLabel: fileSizeLabel.value,
  maxBytes: (assignment.value.max_file_mb || clientPolicy.defaultAssignmentFileMaxMb) * 1024 ** 2,
}))
const editorUpload = computed(() => ({
  state: uploadState.value,
  percent: uploadPercent.value,
  total: uploadTotal.value,
  busy: uploadBusy.value,
  canPause: uploadCanPause.value,
  canCancel: uploadCanCancel.value,
  canRestart: upload.canRestart?.value,
  loaded: uploadLoaded.value,
  estimate: upload.estimate?.value,
  phase: uploadPhase.value,
}))
const sourceCheck = computed(() =>
  checkFile(file.value, allowedExtensions.value, assignment.value.max_file_mb),
)

async function restartUpload() {
  try {
    await ElMessageBox.confirm('将从头上传全部文件，已选文件和填写的内容会保留。', '重新上传', {
      confirmButtonText: '重新上传',
      cancelButtonText: '保留进度',
      type: 'warning',
    })
  } catch {
    return
  }
  if (upload.canRestart.value) await submit(true)
}
function resetFileSelection(clearDraft = false, assignmentId = String(route.params.id)) {
  file.value = null
  if (clearDraft) submissionDraft.clearFileName(assignmentId)
}

// 点击选择和拖拽 drop 都经 FileDropZone 触发这里，统一做后缀/大小校验。
function selectSource(selected) {
  if (selected !== file.value) upload.resetDisplay?.()
  if (selected) file.value = selected
  else resetFileSelection(true)
}
function acceptFile(selected) {
  if (!selected) return
  const validation = sourceCheck.value
  if (!validation.extensionValid) {
    ElMessage.warning(`本作业只接受后缀名：${extensionLabel.value}`)
    resetFileSelection(true)
    return
  }
  if (!validation.sizeValid) {
    ElMessage.warning(`该作业限制单文件不超过 ${fileSizeLabel.value}`)
    resetFileSelection(true)
    return
  }
  submissionDraft.rememberFileName(route.params.id, selected.name)
}
watch(file, acceptFile)

const requirePreview = computed(() => Number(assignment.value.require_preview_image) === 1)
const previewMax = computed(() =>
  Math.min(10, Math.max(1, Number(assignment.value.preview_max_count ?? 3))),
)
const previews = ref([])
function selectPreviews(files) {
  if (
    files.length !== previews.value.length ||
    files.some((item, index) => item !== previews.value[index])
  )
    upload.resetDisplay?.()
  previews.value = files
}
const receipt = ref(null)
const receiptDialog = ref(false)
const checklist = computed(() =>
  buildChecklist({
    questions: questions.value,
    answers: answers.value,
    file: file.value,
    sourceCheck: sourceCheck.value,
    extensionLabel: extensionLabel.value,
    fileSizeLabel: fileSizeLabel.value,
    requirePreview: requirePreview.value,
    previews: previews.value,
    previewMax: previewMax.value,
  }),
)
const checklistComplete = computed(() => checklist.value.every((item) => item.ok))
const { submit, cancelUpload, resetIntent, restoreRecovery, persistRecovery, reviewRecovery } =
  useSubmitFlow({
    assignmentId: () => route.params.id,
    assignment,
    submission,
    content,
    editingSubmission,
    submissionLocked,
    confirming,
    loading,
    submissionState,
    requestReference,
    file,
    previews,
    checklist,
    upload,
    uploadPhase,
    deadline,
    serverLate,
    saveDraft,
    refreshPolicy,
    failureCategory,
    submissionDraft,
    load,
    onSuccess: async (result, targetAssignmentId) => {
      if (String(route.params.id) !== targetAssignmentId) return
      receipt.value = result
      receiptDialog.value = true
      resetFileSelection(false, targetAssignmentId)
      previews.value = []
      await load()
    },
  })
resetSubmissionIntent = resetIntent
restoreSubmissionRecovery = restoreRecovery

async function copyProblemReference() {
  if (!requestReference.value) return
  try {
    await navigator.clipboard.writeText(requestReference.value)
    ElMessage.success('编号已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选择编号')
  }
}

// 冲突后先刷新服务器状态，保留学生已选择的文件和文字。
async function refreshAfterConflict() {
  submissionState.value = { kind: 'idle' }
  resetIntent()
  await load()
}

function startHistoryDownload(payload) {
  downloadTask.start(payload)
}

function closeReceiptAndShowHistory() {
  receiptDialog.value = false
  recordsRef.value?.open()
}

function closeReceiptAndReturn() {
  receiptDialog.value = false
  router.push(`/student/courses/${assignment.value.course_id || ''}`)
}

function startEditingSubmission() {
  if (!canSubmit.value || !submission.value) return
  submissionState.value = { kind: 'idle' }
  editingSubmission.value = true
  file.value = null
  previews.value = []
}

async function cancelEditingSubmission() {
  if (!submission.value) return
  if (hasUnsavedWork()) {
    try {
      await ElMessageBox.confirm('放弃这次修改并返回已提交状态？', '取消修改', {
        confirmButtonText: '放弃修改',
        cancelButtonText: '继续编辑',
        type: 'warning',
      })
    } catch {
      return
    }
  }
  const assignmentId = String(route.params.id)
  submissionDraft.clearContent(assignmentId)
  submissionDraft.clearFileName(assignmentId)
  resetFileSelection(false, assignmentId)
  previews.value = []
  content.value = submission.value.content || ''
  answerValues.value = submission.value?.answer_values || {}
  if (questions.value.length) content.value = JSON.stringify({ answers: answerValues.value })
  submissionDraft.setBaseline(content.value)
  submissionState.value = { kind: 'idle' }
  resetIntent()
  editingSubmission.value = false
}

function hasUnsavedWork() {
  if (!pageLoaded.value) return false
  const currentContent = questions.value.length
    ? JSON.stringify({ answers: answerValues.value })
    : content.value
  return !!file.value || previews.value.length > 0 || currentContent !== contentBaseline.value
}

useSubmitGuard({
  submissionUncertain,
  submissionLocked,
  uploadBusy,
  hasUnsavedWork,
  saveDraft,
  persistRecovery,
})

watch(
  () => route.params.id,
  () => {
    pageLoaded.value = false
    submissionState.value = { kind: 'idle' }
    requestReference.value = ''
    resetSubmissionIntent()
    assignment.value = {}
    context.value = {}
    submission.value = null
    resetFileSelection(false)
    previews.value = []
    receipt.value = null
    receiptDialog.value = false
    answerValues.value = {}
    load()
  },
)

onUnmounted(() => {
  if (uploadBusy.value) upload.pause()
})
</script>

<template>
  <div>
    <div class="assignment-header">
      <div class="page-head assignment-heading">
        <div>
          <el-button text @click="router.push(`/student/courses/${assignment.course_id || ''}`)"
            >← 课程作业</el-button
          >
          <h1>{{ assignment.title || '作业详情' }}</h1>
          <p>{{ assignment.course_name }}</p>
        </div>
      </div>
      <StudentDeadlineCard
        v-if="pageLoaded && !pageError"
        class="assignment-deadline"
        label="截止时间"
        :deadline="context.effective_deadline || ''"
      />
      <div class="assignment-header-tools">
        <SubmissionRecords
          v-if="(pageLoaded && !pageError) || receipt"
          :key="route.params.id"
          ref="recordsRef"
          :api-base="submission?.api_base || receipt?.api_base || ''"
          @download="startHistoryDownload"
        />
      </div>
    </div>

    <el-skeleton v-if="pageLoading && !pageLoaded" :rows="8" animated />
    <LoadErrorRetry v-if="pageError" :message="pageError" @retry="load" />

    <el-alert
      v-if="showDeadlineReminder && deadlineView.kind === 'warning'"
      :title="deadlineView.text"
      description="请尽快完成并提交，避免网络或文件上传耗时造成迟交。"
      type="warning"
      show-icon
      :closable="false"
      style="margin-bottom: 18px"
    />
    <el-alert
      v-else-if="showDeadlineReminder && deadlineView.kind === 'late'"
      title="作业已超过截止时间"
      :description="canSubmit ? '本次提交将记为迟交，老师可以看到。' : ''"
      type="error"
      show-icon
      :closable="false"
      style="margin-bottom: 18px"
    />

    <section v-if="context.group" class="panel submission-group">
      <div class="submission-group-head">
        <h3>本次作业小组：{{ context.group.name }}</h3>
        <span class="hint">{{ context.members?.length ?? 0 }} 人</span>
      </div>
      <GroupMemberList :members="context.members ?? []" />
      <p v-if="designatedSubmitter && assignment.group_submit_policy !== 'any'" class="hint">
        本组指定提交人：{{ designatedSubmitter.name }}
      </p>
      <p v-if="!submission" class="hint">本组尚未提交。</p>
      <p v-if="canSubmit || !submission" class="submission-group-access">
        {{ context.can_submit ? '你可以代表本组提交。' : '当前账号没有本组提交权限。' }}
        全组共用提交次数和成果。
      </p>
    </section>
    <div v-if="pageLoaded" class="detail-grid">
      <section class="panel">
        <h2>作业要求</h2>
        <p class="hint">
          <template v-if="Number(assignment.counts_toward_grade ?? 1) === 1">
            满分 {{ assignment.total_score }} ·
          </template>
          {{
            assignment.allow_resubmit_count === 0
              ? '不允许自行重交'
              : assignment.allow_resubmit_count === -1
                ? '自行重交不限次数'
                : '可自行重交 ' + assignment.allow_resubmit_count + ' 次'
          }}
        </p>
        <p class="hint">
          {{
            assignment.submission_mode === 'append'
              ? '追加提交会保留之前的文件。'
              : '覆盖提交会替换之前的文件。'
          }}
          首次提交和教师退回后的补交不占重交次数。
        </p>
        <RichTextContent
          :content="assignment.description || '老师暂未填写详细要求。'"
          :format="assignment.description_format"
        />
        <p v-if="questions.length" class="hint">
          本作业设有
          {{ questions.length }}
          道必答题目，请在“提交作业”区域查看题目与答题规范，并逐题填写答案。
        </p>
      </section>

      <aside
        class="panel"
        :class="{ 'late-submit-panel': showDeadlineReminder && deadlineView.kind === 'late' }"
      >
        <StudentSubmissionStatus
          v-if="submission && !editingSubmission && !submissionUncertain"
          :submission="submission"
          :context="context"
          :can-submit="canSubmit"
          :block-reason="submissionBlockReason"
          @edit="startEditingSubmission"
        />
        <StudentSubmissionEditor
          v-else-if="canSubmit || submissionUncertain"
          :assignment="assignment"
          :draft-status="draftStatus"
          :submission="submission"
          :questions="questions"
          :answers="answers"
          :file="file"
          :previews="previews"
          :require-preview="requirePreview"
          :preview-max="previewMax"
          :constraints="editorConstraints"
          :checklist="checklist"
          :checklist-complete="checklistComplete"
          :submission-state="submissionState"
          :submission-state-title="submissionStateTitle"
          :submission-locked="submissionLocked"
          :submission-uncertain="submissionUncertain"
          :can-submit="canSubmit"
          :submission-block-reason="submissionBlockReason"
          :upload="editorUpload"
          :loading="loading"
          :confirming="confirming"
          :deadline-view="deadlineView"
          @update:file="selectSource"
          @update:previews="selectPreviews"
          @set-answer="setRequiredAnswer"
          @cancel-edit="cancelEditingSubmission"
          @submit="submit"
          @copy-reference="copyProblemReference"
          @defer-recovery="closeReceiptAndReturn"
          @review-recovery="reviewRecovery"
          @refresh-conflict="refreshAfterConflict"
          @pause-upload="upload.pause"
          @restart-upload="restartUpload"
          @cancel-upload="cancelUpload"
        />
        <template v-else>
          <h3>提交状态</h3>
          <p class="hint">{{ submissionBlockReason }}</p>
          <p v-if="questions.length" class="hint">必答题要求</p>
          <ol v-if="questions.length">
            <li v-for="question in questions" :key="question.id">
              {{ question.title }}
            </li>
          </ol>
        </template>
      </aside>
    </div>

    <ExtensionsPanel
      v-if="pageLoaded"
      :key="route.params.id"
      :assignment-id="route.params.id"
      :can-apply="!submissionUncertain && context.can_submit && !!assignment.deadline"
      :readonly="assignment.course_status === 'archived' || assignment.status !== 'published'"
      @changed="load"
    />
    <div class="submission-help-actions">
      <router-link class="el-button" to="/help#student-submit"
        ><span>提交、重试与回执说明</span></router-link
      >
    </div>
    <StudentSubmissionReceipt
      v-model="receiptDialog"
      :receipt="receipt"
      @show-history="closeReceiptAndShowHistory"
      @return-to-course="closeReceiptAndReturn"
    />
    <DownloadTaskPanel :download-task="downloadTask" />
  </div>
</template>

<style scoped>
.submission-group {
  margin: 16px 0;
}
.submission-group-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 12px;
}
.submission-group-head h3 {
  margin: 0;
}
.submission-group-access {
  margin: 12px 0 0;
  color: var(--color-text-muted);
}
.assignment-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 24px;
  margin-bottom: 26px;
}
.assignment-heading {
  flex: 1;
  min-width: 0;
  margin-bottom: 0;
}
.assignment-heading h1 {
  overflow-wrap: anywhere;
}
.assignment-header-tools {
  grid-column: 3;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
  max-width: 100%;
}
.assignment-deadline {
  grid-column: 2;
  grid-row: 1;
  justify-self: center;
  margin-bottom: 0;
}
.submission-help-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
}
.submission-help-actions .el-button {
  margin: 0;
  text-decoration: none;
}
.detail-grid {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.late-submit-panel {
  border-color: var(--color-danger-border);
  box-shadow: 0 10px 30px var(--color-shadow);
}
@media (max-width: 1120px), (max-height: 640px) {
  .assignment-header {
    gap: 12px;
    margin-bottom: 12px;
  }
  .assignment-heading h1 {
    font-size: 21px;
  }
  .detail-grid {
    gap: 12px;
  }
  .detail-grid > .panel {
    min-width: 0;
    padding: 14px;
    overflow-wrap: anywhere;
  }
  .submission-group {
    padding: 14px;
  }
}
@media (max-width: 800px) {
  .assignment-header {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .assignment-deadline,
  .assignment-header-tools {
    grid-column: 1;
    grid-row: auto;
  }
  .assignment-header-tools {
    align-items: center;
  }
  .detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
