<script setup>
import AssignmentRoster from './AssignmentRoster.vue'
import GroupSnapshot from '../../_shared/web/shared/business/groups/GroupSnapshot.vue'
import { clientPolicy } from '../../_shared/web/shared/base/api/apiRequest.js'
import RichTextEditor from '../../_shared/web/shared/ui/content/RichTextEditor.vue'
import { computed, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { editableRichText, confirmDiscard } from '../../_shared/web/shared/ui/content/richText.js'
import { createAssignmentForm } from './assignmentForm.js'
import { createRequiredQuestionId } from './requiredQuestionId.js'
const props = defineProps({
  courseId: { type: [String, Number], required: true },
  groupEnabled: Boolean,
})
const emit = defineEmits(['changed'])
const assignmentDialog = ref(false)
const editId = ref(null)
const imageBusy = ref(false)
let initialForm
async function closeEditor() {
  if (saving.value) return
  if (!(await confirmDiscard(formState.value, initialForm, imageBusy.value, ElMessageBox.confirm)))
    return
  assignmentDialog.value = false
}
const saving = ref(false)
const publishing = ref(false)
const requiredQuestionList = ref([])
const requiredQuestionDialog = ref(false)
const editingQuestionId = ref(null)
const questionForm = reactive({
  title: '',
  guidance: '',
  maxChars: clientPolicy.requiredAnswerMaxChars,
})
const assignmentForm = reactive(createAssignmentForm())
const copying = ref(false)
const sourceId = ref(null)
const modeLocked = ref(false)
const initialGroup = ref(false)
const oldAttempts = ref(0)
const oldLimit = ref(null)
const noDeadline = ref(true)
const endTime = new Date(2000, 0, 1, 23, 59, 0)
const rosterDialog = ref(null),
  roster = ref([]),
  original = ref([]),
  students = ref([]),
  version = ref(''),
  rosterHint = ref(''),
  currentAssignment = ref(null)
let requestId = 0
let draftGroupIds = []
const canGroup = computed(() => props.groupEnabled && Boolean(version.value))
const rosterBlocked = computed(
  () => assignmentForm.work_mode === 'group' && !modeLocked.value && !canGroup.value,
)
function asRoster(groups) {
  return groups.map((g) => ({
    name: g.name,
    member_ids: g.members.map((m) => m.id),
    leader_id: g.snapshot_leader_id ?? g.leader_id,
    submitter_id: g.submitter_id ?? g.leader_id,
  }))
}
async function loadRoster(assignment, action) {
  const id = ++requestId
  draftGroupIds = []
  currentAssignment.value = assignment
  version.value = ''
  roster.value = []
  students.value = []
  original.value = []
  rosterHint.value = ''
  if (!props.groupEnabled && !initialGroup.value) return
  rosterHint.value = '正在读取分组…'
  try {
    const [course, saved] = await Promise.all([
      props.groupEnabled && !modeLocked.value
        ? api.get('/courses/' + props.courseId + '/assignment-roster')
        : null,
      initialGroup.value ? api.get('/assignments/' + assignment.id + '/groups') : null,
    ])
    if (id !== requestId || !assignmentDialog.value) return
    const groups = course?.data.groups || []
    draftGroupIds = saved?.data.map((g) => g.id) ?? []
    students.value = groups.flatMap((g) => g.members)
    original.value = asRoster(groups)
    roster.value = saved?.data.length ? asRoster(saved.data) : original.value
    initialForm = JSON.stringify({
      ...JSON.parse(initialForm),
      roster: initialGroup.value ? roster.value : [],
    })
    version.value = course?.data.version || ''
    rosterHint.value = ''
    if (action && canGroup.value) rosterDialog.value.open(roster.value, action === 'publish')
  } catch (error) {
    if (id === requestId) rosterHint.value = messageOf(error)
  }
}
function confirmRoster(rows, publish) {
  roster.value = rows
  if (publish) saveAssignment(true, true)
}

const formState = computed(() => ({
  assignmentForm,
  noDeadline: noDeadline.value,
  roster: assignmentForm.work_mode === 'group' ? roster.value : [],
}))
const formatsOpen = ref(false)
const commonFormats = [
  'doc',
  'docx',
  'pdf',
  'ppt',
  'pptx',
  'xlsx',
  'jpg',
  'jpeg',
  'png',
  'dwg',
  'psd',
  'skp',
  'zip',
  'rar',
  '7z',
]
const extensions = computed(() => [
  ...new Set(
    assignmentForm.allowed_extensions
      .split(/[,，;；\s]+/)
      .map((x) => x.replace(/^\.+/, '').toLowerCase())
      .filter(Boolean),
  ),
])
function toggleFormat(ext) {
  const list = extensions.value
  assignmentForm.allowed_extensions = (
    list.includes(ext) ? list.filter((x) => x !== ext) : [...list, ext]
  ).join(', ')
}
function openForm(assignment, action) {
  copying.value = action === 'copy'
  sourceId.value = copying.value ? assignment.id : null
  if (copying.value) {
    assignment = {
      ...assignment,
      id: null,
      status: 'draft',
      deadline: null,
      groups_locked: 0,
      has_submissions: false,
      score_locked: 0,
      required_questions: (assignment.required_questions || []).map((q) => ({ ...q })),
    }
    action = undefined
  }
  formatsOpen.value = false
  modeLocked.value = Boolean(
    assignment &&
    (assignment.status !== 'draft' || assignment.groups_locked || assignment.has_submissions),
  )
  initialGroup.value = !copying.value && assignment?.work_mode === 'group'
  oldAttempts.value = assignment?.allow_resubmit_count || 0
  oldLimit.value = assignment?.max_file_mb
  noDeadline.value = !assignment?.deadline
  editId.value = assignment?.id || null
  Object.assign(
    assignmentForm,
    assignment
      ? {
          ...createAssignmentForm(),
          title: assignment.title,
          assignment_summary: assignment.assignment_summary ?? '',
          description: editableRichText(assignment.description, assignment.description_format),
          required_questions: assignment.required_questions || [],
          deadline: assignment.deadline,
          counts_toward_grade: Number(assignment.counts_toward_grade ?? 1) === 1,
          total_score: assignment.total_score,
          allow_resubmit_count: assignment.allow_resubmit_count,
          submission_mode: assignment.submission_mode || 'overwrite',
          max_file_mb: assignment.max_file_mb || clientPolicy.defaultAssignmentFileMaxMb,
          work_mode: assignment.work_mode || 'individual',
          group_submit_policy: assignment.group_submit_policy || 'designated',
          allowed_extensions: assignment.allowed_extensions || '',
          require_preview_image: Number(assignment.require_preview_image ?? 0) === 1,
          preview_max_count: Number(assignment.preview_max_count ?? 3),
        }
      : createAssignmentForm(),
  )
  requiredQuestionList.value = assignmentForm.required_questions || []
  requiredQuestionDialog.value = false
  assignmentDialog.value = true
  loadRoster(assignment, action)
  initialForm = JSON.stringify(formState.value)
}
function openRequiredQuestion(question) {
  editingQuestionId.value = question?.id || null
  Object.assign(questionForm, {
    title: question?.title || '',
    guidance: question?.guidance || '',
    maxChars: question?.maxChars ?? clientPolicy.requiredAnswerMaxChars,
  })
  requiredQuestionDialog.value = true
}
async function confirmRequiredQuestion() {
  const question = {
    id: editingQuestionId.value || createRequiredQuestionId(),
    title: questionForm.title,
    guidance: questionForm.guidance,
    maxChars: Number(questionForm.maxChars),
  }
  const questions = editingQuestionId.value
    ? requiredQuestionList.value.map((item) => (item.id === question.id ? question : item))
    : [...requiredQuestionList.value, question]
  try {
    const { data } = await api.post('/courses/' + props.courseId + '/required-questions/validate', {
      questions,
    })
    requiredQuestionList.value = data.questions
    assignmentForm.required_questions = data.questions
    requiredQuestionDialog.value = false
  } catch (error) {
    ElMessage.warning(messageOf(error))
  }
}
async function removeRequiredQuestion(question) {
  try {
    await ElMessageBox.confirm(
      '确认删除这道必答题目及其答题规范？保存作业后生效，已有提交记录会保留。',
      '删除必答题目',
      { type: 'warning' },
    )
    requiredQuestionList.value = requiredQuestionList.value.filter(
      (item) => item.id !== question.id,
    )
    assignmentForm.required_questions = requiredQuestionList.value
  } catch {
    // Cancelling keeps the confirmed question intact.
  }
}
async function saveAssignment(publish = false, confirmed = false) {
  if (saving.value) return
  if (imageBusy.value) return ElMessage.warning('请等待图片上传完成，或处理失败图片')
  if (requiredQuestionDialog.value) return ElMessage.warning('请先确定或取消正在编辑的必答题目')
  const summary = assignmentForm.assignment_summary.trim()
  if (!summary) return ElMessage.warning('请填写作业摘要')
  if (summary.length > clientPolicy.limits.assignmentSummary)
    return ElMessage.warning(`作业摘要不能超过${clientPolicy.limits.assignmentSummary}字`)
  const payload = { ...assignmentForm, assignment_summary: summary, description_format: 'html' }
  if (!noDeadline.value && !assignmentForm.deadline)
    return ElMessage.warning('请选择截止时间或勾选不设截止时间')
  if (assignmentForm.allowed_extensions.trim() && !extensions.value.length)
    return ElMessage.warning('请输入有效后缀，或清空文件格式')
  if (copying.value) payload.copy_from_id = sourceId.value
  payload.allowed_extensions = extensions.value.join(',')
  payload.deadline = noDeadline.value ? null : assignmentForm.deadline
  if (rosterBlocked.value) return ElMessage.warning(rosterHint.value || '请先锁定课程分组')
  if (assignmentForm.work_mode === 'group' && !modeLocked.value) {
    if (publish && !confirmed) return rosterDialog.value.open(roster.value, true)
    payload.roster = roster.value
    payload.roster_version = version.value
  }
  if (editId.value && !modeLocked.value) payload.draft_group_ids = draftGroupIds
  if (publish) {
    if (editId.value) payload.publish = true
    else payload.status = 'published'
  }
  publishing.value = publish
  saving.value = true
  try {
    const { data } = editId.value
      ? await api.put(`/assignments/${editId.value}`, payload)
      : await api.post(`/courses/${props.courseId}/assignments`, payload)
    assignmentDialog.value = false
    const result = publish ? '作业已发布' : '作业已保存'
    ElMessage.success(
      data.cancelled_extension_count
        ? result + '，已取消 ' + data.cancelled_extension_count + ' 条待审批延期申请'
        : result,
    )
    emit('changed')
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    saving.value = false
  }
}

defineExpose({ openForm })
</script>
<template>
  <el-dialog
    v-model="assignmentDialog"
    :title="copying ? '复制作业' : editId ? '编辑作业' : '创建作业'"
    width="min(1180px,96vw)"
    top="3vh"
    class="markdown-dialog"
    destroy-on-close
    :close-on-click-modal="false"
    :before-close="closeEditor"
    :close-on-press-escape="!saving"
    :show-close="!saving"
    ><el-form label-position="top">
      <el-divider content-position="left">作业内容</el-divider>
      <p v-if="editId" class="hint">
        修改后的要求用于之后的提交；已有提交、历史附件和照片不会被隐藏。
      </p>
      <el-form-item label="作业标题"><el-input v-model="assignmentForm.title" /></el-form-item>
      <el-form-item label="作业摘要" required>
        <el-input
          v-model="assignmentForm.assignment_summary"
          aria-label="作业摘要"
          type="textarea"
          :rows="2"
          :maxlength="clientPolicy.limits.assignmentSummary"
          show-word-limit
          placeholder="简要说明任务内容和成果要求，显示在师生作业卡片中"
        />
      </el-form-item>
      <el-form-item label="作业要求"
        ><RichTextEditor
          v-if="assignmentDialog"
          v-model="assignmentForm.description"
          :course-id="courseId"
          label="作业要求富文本"
          @busy="imageBusy = $event"
      /></el-form-item>
      <el-divider content-position="left">必答题目（可选）</el-divider>
      <p class="hint">
        可添加多道题目。每道题填写题目和答题规范，点击“确定”后锁定；学生只能查看题目与规范，并逐题填写答案。提交时仍须上传源文件。
      </p>
      <article
        v-for="(question, index) in requiredQuestionList"
        :key="question.id"
        class="confirmed-question"
      >
        <div class="question-heading">
          <strong>必答题目 {{ index + 1 }}</strong>
          <el-tag class="question-status" size="small" type="info" effect="plain"
            >已确认 · 已锁定</el-tag
          >
          <div class="question-actions">
            <el-button size="small" text @click="openRequiredQuestion(question)"
              >解锁修改</el-button
            >
            <el-button size="small" type="danger" text @click="removeRequiredQuestion(question)"
              >删除</el-button
            >
          </div>
        </div>
        <p class="question-text">{{ question.title }}</p>
        <div v-if="question.guidance" class="question-guidance">
          <span class="question-guidance-label">答题规范</span>
          <p>{{ question.guidance }}</p>
        </div>
        <p class="question-limit">
          答案最多 {{ question.maxChars ?? clientPolicy.requiredAnswerMaxChars }} 字
        </p>
      </article>
      <el-button
        :disabled="requiredQuestionList.length >= 50"
        type="primary"
        plain
        @click="openRequiredQuestion()"
        >＋ 新增必答题目</el-button
      >
      <p v-if="!requiredQuestionList.length" class="hint">
        尚未设置必答题目，学生按原作业要求提交。
      </p>
      <div class="settings">
        <section class="rule-section">
          <el-divider content-position="left">提交规则</el-divider>
          <el-form-item label="组织方式">
            <el-radio-group v-model="assignmentForm.work_mode" :disabled="modeLocked"
              ><el-radio value="individual">个人作业</el-radio
              ><el-radio value="group" :disabled="!canGroup">分组作业</el-radio></el-radio-group
            >
            <span v-if="modeLocked" class="hint"
              >已发布、已锁定或已有提交的作业不能更改组织方式。</span
            >
            <span v-else-if="!groupEnabled" class="hint"
              >如需分组，请在「编辑课程」中开启分组作业。</span
            >
            <span v-else-if="!canGroup" class="hint">{{
              rosterHint || '请先在「分组」页面锁定分组名单。'
            }}</span>
            <span v-if="initialGroup && assignmentForm.work_mode === 'individual'" class="hint"
              >保存后将清除本次作业的草稿分组，课程分组不受影响。</span
            >
          </el-form-item>
          <el-form-item v-if="assignmentForm.work_mode === 'group'" label="分组名单">
            <template v-if="roster.length"
              ><span class="roster-status">{{ modeLocked ? '名单已固定' : '已完成分组' }}</span>
              <span
                >{{ roster.length }} 组／{{
                  roster.reduce((sum, g) => sum + g.member_ids.length, 0)
                }}
                人</span
              >
              <GroupSnapshot
                v-if="modeLocked"
                :assignment="currentAssignment"
                :readonly="!groupEnabled"
                trigger-label="查看名单"
              />
              <el-button v-else link type="primary" @click="rosterDialog.open(roster)"
                >查看名单</el-button
              ></template
            >
            <span v-else class="hint">{{ rosterHint }}</span>
          </el-form-item>
          <el-form-item v-if="assignmentForm.work_mode === 'group'" label="提交权限">
            <el-radio-group v-model="assignmentForm.group_submit_policy"
              ><el-radio value="designated">指定成员提交</el-radio
              ><el-radio value="any">任一组员提交</el-radio></el-radio-group
            >
            <div class="hint full">
              <template v-if="assignmentForm.group_submit_policy === 'designated'"
                >默认由组长提交，可在「查看名单」中更换。</template
              >全组共用提交记录与重交次数。<template v-if="!modeLocked"
                >发布后固定本次名单。</template
              >
            </div>
          </el-form-item>
          <div class="deadline-grade">
            <el-form-item label="截止时间">
              <el-date-picker
                v-model="assignmentForm.deadline"
                type="datetime"
                aria-label="截止时间"
                :disabled="noDeadline"
                :default-time="endTime"
                :clearable="false"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="选择日期和时间"
              />
              <el-checkbox v-model="noDeadline">不设截止时间</el-checkbox> </el-form-item
            ><el-form-item label="参与评分">
              <el-switch v-model="assignmentForm.counts_toward_grade" aria-label="参与评分" />
              <div v-if="assignmentForm.counts_toward_grade" class="inline-field">
                满分<el-input-number
                  aria-label="满分"
                  v-model="assignmentForm.total_score"
                  :disabled="Boolean(currentAssignment?.score_locked)"
                  :min="1"
                  style="width: 130px"
                />
                <small v-if="currentAssignment?.score_locked">已有评分，满分已锁定</small>
              </div>
            </el-form-item>
          </div>
          <el-form-item class="rule-box" label="自行重交"
            ><el-select
              aria-label="允许重交次数"
              v-model="assignmentForm.allow_resubmit_count"
              style="width: 160px"
            >
              <el-option label="不允许重交" :value="0" />
              <el-option v-for="n in 10" :key="n" :label="n + ' 次'" :value="n" />
              <el-option
                v-if="oldAttempts > 10"
                :label="oldAttempts + ' 次（原设置）'"
                :value="oldAttempts"
              />
              <el-option label="不限" :value="-1" /> </el-select
            ><el-radio-group
              v-if="assignmentForm.allow_resubmit_count !== 0"
              class="mode-options"
              v-model="assignmentForm.submission_mode"
              aria-label="重交方式"
            >
              <el-radio-button value="overwrite">覆盖提交</el-radio-button>
              <el-radio-button value="append">追加提交</el-radio-button>
            </el-radio-group>
            <span class="hint"
              ><template v-if="assignmentForm.allow_resubmit_count !== 0">{{
                assignmentForm.submission_mode === 'append'
                  ? '保留原文件，追加新文件。'
                  : '新文件替换原文件。'
              }}</template
              >首次提交和退回补交不计次数。</span
            >
          </el-form-item>
        </section>
        <section class="file-section">
          <el-divider content-position="left">文件要求</el-divider>
          <el-form-item label="单文件上限">
            <el-radio-group v-model="assignmentForm.max_file_mb" class="size-options">
              <el-radio-button
                v-for="size in clientPolicy.assignmentFileSizeOptionsMb"
                :key="size"
                :value="size"
                >{{ size === 1024 ? '1 GB' : size + ' MB' }}</el-radio-button
              >
              <el-radio-button
                v-if="oldLimit && !clientPolicy.assignmentFileSizeOptionsMb?.includes(oldLimit)"
                :value="oldLimit"
                >{{ oldLimit }} MB（原设置）</el-radio-button
              >
            </el-radio-group>
          </el-form-item>
          <el-form-item label="文件格式">
            <div class="format-input">
              <el-input
                v-model="assignmentForm.allowed_extensions"
                clearable
                aria-label="允许的文件后缀名"
                placeholder="留空不限，如 PDF, ZIP"
                @blur="assignmentForm.allowed_extensions = extensions.join(', ')"
              />
              <el-button :aria-expanded="formatsOpen" @click="formatsOpen = !formatsOpen"
                >常用格式 {{ formatsOpen ? '▴' : '▾' }}</el-button
              >
            </div>
            <span class="hint">用逗号分隔，最多 20 种。仅限系统支持的格式。</span>
            <div v-if="formatsOpen" class="format-row" role="group" aria-label="常用文件格式">
              <button
                v-for="ext in commonFormats"
                :key="ext"
                type="button"
                :aria-pressed="extensions.includes(ext)"
                @click="toggleFormat(ext)"
              >
                {{ ext.toUpperCase() }}
              </button>
            </div>
          </el-form-item>
          <el-form-item label="作业预览图">
            <el-checkbox
              v-model="assignmentForm.require_preview_image"
              aria-label="要求学生提交作业预览图"
              >要求提交</el-checkbox
            >
            <template v-if="assignmentForm.require_preview_image">
              <div class="inline-field">
                最多<el-select
                  aria-label="最多提交图片数量"
                  v-model="assignmentForm.preview_max_count"
                  style="width: 94px"
                >
                  <el-option v-for="n in 10" :key="n" :label="n + ' 张'" :value="n"
                /></el-select>
              </div>
              <span class="hint">至少 1 张 JPG 或 PNG，单张 ≤ 20 MB，大小单独计算。</span>
            </template>
          </el-form-item>
        </section>
      </div></el-form
    ><template #footer
      ><el-button :disabled="Boolean(saving)" @click="closeEditor">取消</el-button
      ><el-button
        :type="modeLocked ? 'primary' : 'default'"
        :disabled="imageBusy || saving || rosterBlocked"
        :loading="saving && !publishing"
        @click="saveAssignment()"
        >{{ copying ? '保存为草稿' : '保存' }}</el-button
      >
      <el-button
        v-if="!modeLocked && !copying"
        type="primary"
        :disabled="imageBusy || saving || rosterBlocked"
        :loading="saving && publishing"
        @click="saveAssignment(true)"
        >发布</el-button
      ></template
    ></el-dialog
  >
  <AssignmentRoster
    ref="rosterDialog"
    :groups="original"
    :students="students"
    :assignment="assignmentForm"
    :no-deadline="noDeadline"
    :designated="assignmentForm.group_submit_policy === 'designated'"
    :saving="saving"
    @confirm="confirmRoster"
  />
  <el-dialog
    v-model="requiredQuestionDialog"
    :title="editingQuestionId ? '修改必答题目' : '新增必答题目'"
    width="min(720px,94vw)"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-form label-position="top">
      <el-form-item label="必答题目" required>
        <el-input
          v-model="questionForm.title"
          aria-label="必答题目"
          type="textarea"
          :rows="2"
          maxlength="2000"
          show-word-limit
          placeholder="例如：你完成本次作业所花的时间是多少？"
        />
      </el-form-item>
      <el-form-item label="答题规范" required>
        <el-input
          v-model="questionForm.guidance"
          aria-label="答题规范"
          type="textarea"
          :rows="4"
          maxlength="10000"
          show-word-limit
          placeholder="例如：请以小时为单位，按“总用时：X小时；主要工作：……”的格式作答。"
        />
      </el-form-item>
      <el-form-item label="最多字符数">
        <el-input-number
          v-model="questionForm.maxChars"
          aria-label="每题最多字符数"
          :min="1"
          :max="clientPolicy.requiredAnswerMaxChars"
          :precision="0"
          :step="100"
          controls-position="right"
        />
        <span class="hint" style="margin-left: 10px">默认 5000 字，可设置为 1–5000 字</span>
      </el-form-item>
    </el-form>
    <p class="hint">
      点击“确定”后，这道题目与规范将锁定为只读条目。需要调整时可点击“解锁修改”，最终随作业一起保存。
    </p>
    <template #footer>
      <el-button @click="requiredQuestionDialog = false">取消编辑</el-button>
      <el-button type="primary" @click="confirmRequiredQuestion">确定</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.roster-status {
  color: var(--el-color-success-dark-2);
}
.roster-status::before {
  content: '●';
  margin-right: 7px;
  color: var(--el-color-success);
}
.deadline-grade :deep(.el-form-item:last-child) {
  margin-left: auto;
}
@media (max-width: 650px) {
  .deadline-grade :deep(.el-form-item:last-child) {
    margin-left: 0;
  }
}
.rule-section,
.file-section {
  display: flow-root;
}
.settings :deep(.el-divider) {
  margin: 24px 0 21px;
}
.settings :deep(.el-form-item) {
  display: flex;
  align-items: flex-start;
  margin-bottom: 16px;
}
.settings :deep(.el-form-item__label) {
  width: 108px;
  flex: none;
  justify-content: flex-start;
  margin: 0;
  line-height: 32px;
  height: auto;
}
.settings :deep(.el-form-item__content) {
  flex: 1;
  min-width: 0;
  gap: 10px 20px;
}
.deadline-grade {
  display: flex;
  flex-wrap: wrap;
  column-gap: 44px;
  align-items: center;
}
.deadline-grade :deep(.el-form-item) {
  max-width: 100%;
}
@media (min-width: 651px) {
  .deadline-grade :deep(.el-form-item:last-child .el-form-item__label) {
    width: 76px;
  }
}
.settings .hint {
  font-size: 13px;
  line-height: 1.55;
}
.inline-field,
.format-input {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.format-input {
  width: min(430px, 100%);
}
.format-input .el-input {
  flex: 1;
  min-width: 0;
}
.format-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  width: 100%;
  min-width: 0;
}
.format-row button {
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  padding: 3px 9px;
  cursor: pointer;
}
.format-row button:hover,
.format-row button[aria-pressed='true'] {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
.size-options {
  row-gap: 5px;
}
.size-options :deep(.el-radio-button__inner) {
  min-width: 80px;
}
@media (max-width: 650px) {
  .settings :deep(.el-form-item) {
    display: block;
  }
  .settings :deep(.el-form-item__label) {
    line-height: 28px;
    margin-bottom: 4px;
  }
  .settings :deep(.el-form-item__content) {
    gap: 8px 10px;
  }
  .size-options :deep(.el-radio-button__inner) {
    min-width: 65px;
    padding: 8px 7px;
  }
}
.confirmed-question {
  margin: 14px 0;
  padding: 16px 18px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
}
.question-heading {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.question-heading strong {
  color: var(--color-text-secondary);
  font-size: 14px;
  font-weight: 600;
}
.question-status {
  --el-tag-bg-color: var(--color-surface-subtle);
  --el-tag-border-color: var(--color-border);
  --el-tag-text-color: var(--color-text-muted);
}
.question-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-left: auto;
}
.question-actions .el-button {
  margin: 0;
}
.question-text,
.question-guidance p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.question-text {
  margin: 12px 0 0;
  color: var(--color-text);
  font-size: 15px;
  line-height: 1.75;
}
.question-guidance {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: baseline;
  gap: 12px;
  margin-top: 10px;
  font-size: 14px;
  line-height: 1.75;
}
.question-guidance-label {
  color: var(--color-text-muted);
  font-size: 13px;
}
.question-guidance p {
  margin: 0;
  color: var(--color-text-secondary);
}
.question-limit {
  margin: 10px 0 0;
  color: var(--color-text-muted);
  font-size: 12px;
  line-height: 1.6;
}
@media (max-width: 600px) {
  .confirmed-question {
    padding: 14px;
  }
  .question-guidance {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
}
</style>
