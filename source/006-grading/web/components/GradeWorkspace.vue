<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import PreviewGallery from '../../../_shared/web/shared/files/preview/PreviewGallery.vue'
import ImagePreviewDialog from '../../../_shared/web/shared/files/preview/ImagePreviewDialog.vue'
import { gradeSubmission, returnSubmission } from '../gradingApi.js'
import RequiredAnswerContent from '../../../_shared/web/shared/ui/content/RequiredAnswerContent.vue'
import {
  displayFileName as displayFileNameOf,
  sourceFilesOf,
} from '../../../_shared/web/shared/business/submissions/files.js'
import { readSession } from '../../../_shared/web/shared/base/session/userSession.js'
import {
  readDraftJson,
  writeDraftText,
} from '../../../_shared/web/shared/base/draft/draftStorage.js'

const props = defineProps({
  modelValue: Boolean,
  row: { type: Object, default: null },
  rows: { type: Array, default: () => [] },
  assignment: { type: Object, default: () => ({}) },
  initialIntent: { type: String, default: 'view' },
  progress: Object,
  offset: { type: Number, default: 0 },
  total: Number,
  readonly: Boolean,
})
const emit = defineEmits(['update:modelValue', 'saved', 'download-file', 'navigate', 'marked'])

const position = computed(() => props.rows.findIndex((r) => r.api_base === props.row?.api_base))
const current = computed(() => position.value + 1 + props.offset)
const marking = ref(false)
async function toggleExcellent() {
  const row = props.row
  if (marking.value || !row || archived.value) return
  marking.value = true
  try {
    const { data } = await api.put('/assignments/' + props.assignment.id + '/excellent', {
      id: row.id,
      kind: row.kind || (row.api_base.startsWith('/group-') ? 'group' : 'individual'),
      expected_submit_count: row.submit_count,
      excellent: !row.excellent,
    })
    emit('marked', row, data.excellent)
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    marking.value = false
  }
}
function navigate(direction) {
  if (saving.value || marking.value || position.value < 0) return
  emit('navigate', props.rows[position.value + direction], direction)
}
const form = reactive({ score: null, comment: '', returned_reason: '' })
const saving = ref(false)
const previewOpen = ref(false)
const previewIndex = ref(0)
function openImages(index) {
  previewIndex.value = index
  previewOpen.value = true
}
const draftSaved = ref(false)
const intent = ref('view')
const editingExisting = ref(false)
let settingForm = false
let baseline = ''

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})
const previews = computed(() => props.row?.previews || [])
const sourceFiles = computed(() => (props.row ? sourceFilesOf(props.row) : []))
const displayName = (file) => displayFileNameOf(props.row, file)
const archived = computed(() => props.readonly || props.assignment.course_status === 'archived')
const countsTowardGrade = computed(() => Number(props.assignment.counts_toward_grade ?? 1) === 1)
const canEdit = computed(
  () =>
    !archived.value &&
    (props.row?.status === 'submitted' ||
      (props.row?.status === 'graded' && editingExisting.value)),
)
const statusText = computed(
  () =>
    ({
      submitted: '待批改',
      graded: countsTowardGrade.value ? '已经评分' : '已经阅览',
      returned: '已经退回',
    })[props.row?.status] || '状态未知',
)

const draftKey = () =>
  `draft:grading:${readSession()?.user?.id || 'guest'}:${props.assignment?.id || ''}:${props.row?.api_base || 'none'}:${props.row?.submit_count || 1}:${props.row?.grade_version || 0}:workspace`
function readDraft() {
  return readDraftJson(draftKey())
}
function writeDraft(value) {
  writeDraftText(draftKey(), value)
}
const formSnapshot = () =>
  JSON.stringify({
    score: form.score,
    comment: form.comment,
    returned_reason: form.returned_reason,
  })

function setForm(row, restoreDraft) {
  const initial = {
    score: row?.score ?? null,
    comment: row?.comment || '',
    returned_reason: row?.returned_reason || '',
  }
  baseline = JSON.stringify(initial)
  const saved = restoreDraft ? readDraft() : null
  settingForm = true
  Object.assign(form, saved || initial)
  settingForm = false
  draftSaved.value = !!saved && JSON.stringify(saved) !== baseline
}

function initReview(row, openingIntent) {
  if (!row) return
  editingExisting.value = false
  if (row.status === 'submitted' && !archived.value) {
    intent.value = openingIntent === 'return' ? 'return' : 'grade'
    setForm(row, true)
  } else {
    intent.value = 'view'
    setForm(row, false)
  }
}

watch(
  [visible, () => props.row, () => props.initialIntent],
  ([isVisible, row, openingIntent]) => {
    if (isVisible) {
      previewOpen.value = false
      initReview(row, openingIntent)
    }
  },
  { immediate: true },
)
watch(
  [visible, canEdit, () => form.score, () => form.comment, () => form.returned_reason],
  () => {
    if (!visible.value || !canEdit.value || settingForm || !props.row) return
    const snapshot = formSnapshot()
    if (snapshot === baseline) {
      writeDraft('')
      draftSaved.value = false
    } else {
      writeDraft(snapshot)
      draftSaved.value = true
    }
  },
  { flush: 'sync' },
)

function beginEditing() {
  if (archived.value || props.row?.status !== 'graded') return
  editingExisting.value = true
  intent.value = 'grade'
  setForm(props.row, true)
}
function discardDraft() {
  if (props.row) writeDraft('')
  editingExisting.value = props.row?.status === 'graded' ? editingExisting.value : false
  setForm(props.row, false)
}
async function saveReview(kind) {
  if (saving.value || !canEdit.value) return false
  const score =
    kind === 'grade' && countsTowardGrade.value && form.score !== null && form.score !== ''
      ? Number(form.score)
      : null
  if (kind === 'grade' && countsTowardGrade.value) {
    if (
      score === null ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > props.assignment.total_score
    ) {
      ElMessage.warning(`成绩必须在 0 到 ${props.assignment.total_score} 之间`)
      return false
    }
  } else if (kind === 'return' && !String(form.returned_reason || '').trim()) {
    ElMessage.warning('请填写退回原因，学生会看到这条说明')
    return false
  }

  if (kind === 'return') {
    try {
      await ElMessageBox.confirm('退回后，学生需要修改并重新提交。', '确认退回作业', {
        type: 'warning',
        confirmButtonText: '确认退回',
        cancelButtonText: '继续批改',
      })
    } catch {
      return false
    }
  }

  saving.value = true
  try {
    if (kind === 'grade')
      await gradeSubmission(props.assignment.id, props.row, {
        score,
        comment: form.comment,
      })
    else
      await returnSubmission(props.assignment.id, props.row, {
        returned_reason: form.returned_reason,
      })
    writeDraft('')
    draftSaved.value = false
    ElMessage.success(kind === 'grade' ? '批改已保存' : '作业已退回')
    return {
      ...props.row,
      grade_version: (props.row.grade_version ?? 0) + 1,
      status: kind === 'grade' ? 'graded' : 'returned',
      score: kind === 'grade' && !countsTowardGrade.value ? props.row.score : score,
      comment: kind === 'grade' ? form.comment : '',
      returned_reason: kind === 'return' ? form.returned_reason : '',
    }
  } catch (error) {
    ElMessage.error(messageOf(error))
    return false
  } finally {
    saving.value = false
  }
}

async function saveAndNext() {
  if (props.row?.status !== 'submitted') return
  const savedRow = await saveReview('grade')
  if (!savedRow) return
  const list = props.rows.filter((row) => row.id && row.status === 'submitted')
  const position = list.findIndex((row) => row.api_base === props.row.api_base)
  const next =
    list.slice(position + 1).find((row) => !row.is_test_student) ||
    (!props.total && list.slice(0, position).find((row) => !row.is_test_student)) ||
    null
  emit('saved', savedRow, true, next)
}
async function saveAndClose(kind) {
  const savedRow = await saveReview(kind)
  if (savedRow) {
    emit('saved', savedRow, false, null)
    visible.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    class="grading-workspace-dialog"
    :title="`作业批改 · ${row?.name || row?.name_snapshot || row?.username || ''}`"
    width="min(1600px,98vw)"
    top="2vh"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="workspace">
      <div class="viewer">
        <div class="submission-heading">
          <div>
            <b>{{ row?.username }} {{ row?.name }}</b>
            <span v-if="row?.members?.length" class="hint">
              · {{ row.members.map((member) => member.name).join('、') }}
            </span>
          </div>
          <el-tag
            :type="
              row?.status === 'graded' ? 'success' : row?.status === 'returned' ? 'warning' : ''
            "
          >
            {{ statusText }}<span v-if="row?.is_late && row?.status !== 'returned'"> · 迟交</span>
          </el-tag>
        </div>

        <PreviewGallery
          :previews="previews"
          expandable
          :keyboard-active="!previewOpen"
          @expand="openImages"
        />
        <ImagePreviewDialog
          v-model="previewOpen"
          compare
          :previews="previews"
          :initial-index="previewIndex"
          :title="`作业图片 · ${row?.name || ''}`"
        />

        <section v-if="row?.answer_question || row?.content" class="answer-content">
          <h3>答案</h3>
          <RequiredAnswerContent
            :questions="row.required_questions"
            :values="row.answer_values"
            :content="row.content"
          />
        </section>
        <section class="submission-meta hint">
          <span>提交时间：{{ row?.submitted_at || '—' }}</span>
          <span>第 {{ row?.submit_count || 1 }} 次提交</span>
          <span>实际提交人：{{ row?.submitted_by_name || row?.name || '—' }}</span>
        </section>
        <section v-if="row?.status === 'returned'" class="returned-note">
          <b>退回原因</b>
          <p>{{ row.returned_reason || '老师未填写退回原因。' }}</p>
        </section>
        <section v-if="sourceFiles.length" class="source-files">
          <b>源文件</b>
          <el-button
            v-for="file in sourceFiles"
            :key="file.history_id || file.file_name"
            link
            type="primary"
            @click="emit('download-file', row, file)"
          >
            下载 {{ displayName(file) || '作业文件' }}
          </el-button>
        </section>
      </div>

      <aside class="grade-panel">
        <div v-if="row?.id && row.status !== 'returned'">
          <el-button
            v-if="!archived"
            :disabled="saving"
            :loading="marking"
            :type="row.excellent ? 'warning' : 'default'"
            @click="toggleExcellent"
            >{{ row.excellent ? '★ 已标优秀' : '☆ 标记优秀' }}</el-button
          >
          <span v-else-if="row.excellent">★ 优秀作业</span>
        </div>
        <div v-if="canEdit && (row?.status === 'submitted' || editingExisting)" class="intent-tabs">
          <el-button :type="intent === 'grade' ? 'primary' : 'default'" @click="intent = 'grade'">
            {{ countsTowardGrade ? '评分' : '批阅' }}
          </el-button>
          <el-button :type="intent === 'return' ? 'warning' : 'default'" @click="intent = 'return'">
            退回重做
          </el-button>
        </div>
        <div
          v-else-if="row?.status === 'graded' && !editingExisting && !archived"
          class="view-state"
        >
          <b v-if="countsTowardGrade"
            >已评分：{{ row.score ?? '—' }} / {{ assignment.total_score }}</b
          >
          <b v-else>已阅</b>
          <p>{{ row.comment || '老师未填写评语。' }}</p>
          <el-button type="primary" @click="beginEditing">{{
            countsTowardGrade ? '修改评分' : '修改评语'
          }}</el-button>
        </div>
        <div v-else-if="row?.status === 'returned'" class="view-state">
          <b>作业已经退回</b>
          <p>等待学生修改并重新提交。</p>
        </div>
        <p v-if="draftSaved && canEdit" class="hint draft-hint">
          已恢复未保存的批改草稿，保存后才会更新批改结果。
        </p>

        <template v-if="canEdit && intent === 'grade'">
          <el-form label-position="top" :disabled="saving">
            <el-form-item
              v-if="countsTowardGrade"
              :label="`成绩（满分 ${assignment.total_score}）`"
            >
              <el-input-number
                v-model="form.score"
                :min="0"
                :max="assignment.total_score"
                style="width: 100%"
              />
            </el-form-item>
            <el-form-item label="评语（学生可见，选填）">
              <el-input v-model="form.comment" type="textarea" :rows="5" />
            </el-form-item>
          </el-form>
        </template>
        <template v-else-if="canEdit && intent === 'return'">
          <el-form label-position="top" :disabled="saving">
            <el-form-item label="退回原因（学生可见，必填）">
              <el-input
                v-model="form.returned_reason"
                type="textarea"
                :rows="7"
                placeholder="说明需要修改的内容"
              />
            </el-form-item>
          </el-form>
        </template>
        <p v-else-if="archived" class="hint">课程已归档，评分内容只读。</p>
        <p v-else-if="row?.status === 'returned'" class="hint">
          学生重新提交后，这份作业会重新进入待批改。
        </p>

        <div v-if="canEdit" class="grade-actions">
          <el-button :disabled="saving" @click="discardDraft">放弃草稿</el-button>
          <el-button
            v-if="intent === 'return'"
            type="warning"
            :loading="saving"
            @click="saveAndClose('return')"
          >
            确认退回
          </el-button>
          <template v-else>
            <el-button type="primary" :loading="saving" @click="saveAndClose('grade')">
              {{ countsTowardGrade ? '保存评分' : '确认已阅' }}
            </el-button>
            <el-button
              v-if="row?.status === 'submitted'"
              type="primary"
              plain
              :loading="saving"
              @click="saveAndNext"
            >
              保存并下一份待批改
            </el-button>
          </template>
        </div>
      </aside>
    </div>
    <template #footer>
      <span v-if="progress" class="hint"
        >已批改 {{ progress.graded }} / {{ progress.submitted }} 份
      </span>
      <template v-if="position >= 0 && (total || rows.length) > 1">
        <el-button :disabled="saving || marking || current <= 1" @click="navigate(-1)"
          >上一份</el-button
        >
        <span style="margin: 0 12px">第 {{ current }} / {{ total || rows.length }} 份</span>
        <el-button
          :disabled="saving || marking || current >= (total || rows.length)"
          @click="navigate(1)"
          >下一份</el-button
        >
      </template>
      <el-button :disabled="saving || marking" @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.workspace {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr);
  gap: 20px;
  align-items: start;
}
:global(.grading-workspace-dialog .el-dialog__body) {
  max-height: 82vh;
  overflow-y: auto;
}
.submission-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.answer-content,
.returned-note,
.source-files {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--color-surface-subtle);
}
.answer-content h3 {
  margin: 0 0 8px;
  font-size: 16px;
}
.submission-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-top: 12px;
}
.returned-note {
  color: var(--color-warning-fg);
  background: var(--color-warning-bg);
}
.returned-note p {
  margin: 6px 0 0;
  white-space: pre-wrap;
}
.source-files {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.grade-panel {
  position: sticky;
  top: 0;
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface-subtle);
}
.intent-tabs,
.grade-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
.intent-tabs .el-button,
.grade-actions .el-button {
  flex: 1;
  margin-left: 0;
}
.grade-actions {
  margin-top: 14px;
  flex-wrap: wrap;
}
.view-state {
  margin-bottom: 12px;
}
.view-state p {
  white-space: pre-wrap;
  color: var(--color-text-secondary);
}
.draft-hint {
  color: var(--color-success-fg);
}
@media (max-width: 1000px) {
  .workspace {
    grid-template-columns: 1fr;
  }
  .grade-panel {
    position: static;
  }
}
</style>
