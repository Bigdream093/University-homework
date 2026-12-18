<script setup>
import RichTextContent from '../../_shared/web/shared/ui/content/RichTextContent.vue'
import RequiredAnswerContent from '../../_shared/web/shared/ui/content/RequiredAnswerContent.vue'
import { computed, ref } from 'vue'
import {
  compareAssignmentPriority,
  pendingAssignment,
  studentAssignmentAction,
} from '../../_shared/web/shared/base/time/deadline.js'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { isDialogDismissal } from '../../_shared/web/shared/ui/interaction/dialog.js'
import GroupSnapshot from '../../_shared/web/shared/business/groups/GroupSnapshot.vue'
import { useCollapse } from '../../_shared/web/shared/ui/interaction/useCollapse.js'
const props = defineProps({
  nearestId: Number,
  mode: { type: String, default: 'teacher' },
  assignments: { type: Array, required: true },
  course: { type: Object, required: true },
  loaded: Boolean,
  submissionStatus: Function,
  deadlines: Map,
})
const emit = defineEmits(['edit', 'changed', 'open-assignment'])
const router = useRouter()
const assignmentCard = useCollapse()
const historyOpen = ref(false)
const sections = computed(() => {
  if (props.mode !== 'student') return [{ items: props.assignments }]
  const active = [],
    history = []
  const remaining = (a) => props.deadlines?.get(a.id)?.remainingMs ?? Infinity
  for (const a of props.assignments) {
    const past = a.status === 'closed' || (remaining(a) < 0 && !pendingAssignment(a))
    if (past) history.push(a)
    else active.push(a)
  }
  active.sort((a, b) =>
    compareAssignmentPriority(a, b, props.deadlines?.get(a.id), props.deadlines?.get(b.id)),
  )
  return [{ items: active }, { history: true, items: history }]
})
function cardState(a) {
  if (!pendingAssignment(a)) return a.submission_status || 'unsubmitted'
  if (a.submission_status === 'returned') return 'returned'
  return props.deadlines?.get(a.id)?.kind === 'late' ? 'overdue' : 'unsubmitted'
}
function formatExtensions(value) {
  return String(value || '')
    .split(',')
    .filter(Boolean)
    .map((extension) => '.' + extension)
    .join('、')
}
async function assignmentAction(assignment, action) {
  try {
    if (action === 'delete') {
      await ElMessageBox.confirm('确认删除这项作业？', '确认', { type: 'warning' })
      await api.delete(`/assignments/${assignment.id}`)
    } else {
      if (action === 'publish' && assignment.work_mode === 'group' && !assignment.groups_locked) {
        emit('edit', assignment, 'publish')
        return
      }
      await api.post(`/assignments/${assignment.id}/${action}`)
    }
    ElMessage.success(
      action === 'publish' ? '作业已发布' : action === 'delete' ? '作业已删除' : '作业已关闭',
    )
    emit('changed')
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  }
}
async function moveAssignment(assignment, direction) {
  try {
    await api.post(`/assignments/${assignment.id}/move`, { direction })
    emit('changed')
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
</script>
<template>
  <div class="panel">
    <div v-if="assignments.length">
      <template v-for="section in sections" :key="section.history ? 'history' : 'current'">
        <button
          v-if="section.history && section.items.length"
          type="button"
          class="history-toggle"
          :aria-expanded="historyOpen"
          @click="historyOpen = !historyOpen"
        >
          {{ historyOpen ? '收起' : '展开' }}历史作业（{{ section.items.length }}）
        </button>
        <template v-if="!section.history || historyOpen">
          <article
            :class="{ 'nearest-card': assignment.id === nearestId }"
            v-for="(assignment, index) in section.items"
            :key="assignment.id"
            class="assignment-card collapsible-card"
          >
            <div class="card-head" @click="assignmentCard.toggle(assignment.id)">
              <span
                v-if="mode === 'student'"
                class="badge"
                :class="'submission-state-' + cardState(assignment)"
                >{{ submissionStatus?.(assignment) }}</span
              >
              <template v-else>
                <span class="badge">{{
                  { draft: '草稿', published: '已发布', closed: '已关闭' }[assignment.status]
                }}</span
                ><span v-if="assignment.status !== 'draft'" class="badge" :title="assignment.title"
                  >未交 {{ assignment.unsubmitted_count }}
                  {{ assignment.work_mode === 'group' ? '组' : '人' }}</span
                ><span
                  v-if="assignment.status !== 'draft'"
                  class="badge pending-review-link"
                  role="link"
                  tabindex="0"
                  @click.stop="
                    router.push({
                      path: `/teacher/assignments/${assignment.id}`,
                      query: { filter: 'submitted' },
                    })
                  "
                  @keydown.enter.stop="
                    router.push({
                      path: `/teacher/assignments/${assignment.id}`,
                      query: { filter: 'submitted' },
                    })
                  "
                  >待批改 {{ assignment.pending_review_count }} 份</span
                >
              </template>
              <h3 class="card-title">
                {{ assignment.title }}
                <small v-if="mode === 'teacher' || assignment.work_mode === 'group'">
                  {{ assignment.work_mode === 'group' ? '分组作业' : '个人作业' }}
                </small>
              </h3>
              <template v-if="mode === 'student'">
                <el-button
                  v-if="assignment.id === nearestId"
                  type="primary"
                  size="small"
                  @click.stop="emit('open-assignment', assignment.id)"
                  >最近待交 ·
                  {{
                    studentAssignmentAction(assignment, deadlines?.get(assignment.id)?.kind)
                  }}</el-button
                >
                <span class="hint card-meta"
                  >截止：{{ assignment.effective_deadline || '不限时间' }}</span
                >
                <span
                  v-if="
                    pendingAssignment(assignment) &&
                    ['warning', 'late'].includes(deadlines?.get(assignment.id)?.kind)
                  "
                  class="deadline-notice"
                  :class="deadlines?.get(assignment.id)?.kind"
                >
                  {{ deadlines?.get(assignment.id)?.text }}
                </span>
              </template>
              <template v-else>
                <span class="hint card-meta">截止：{{ assignment.deadline || '不限' }}</span
                ><el-button-group @click.stop
                  ><el-button
                    size="small"
                    :disabled="course.status === 'archived' || index === 0"
                    @click="moveAssignment(assignment, 'up')"
                    >上移</el-button
                  ><el-button
                    size="small"
                    :disabled="course.status === 'archived' || index === assignments.length - 1"
                    @click="moveAssignment(assignment, 'down')"
                    >下移</el-button
                  ></el-button-group
                ><el-button
                  v-if="
                    course.course_type === 'temporary' &&
                    course.status !== 'archived' &&
                    assignment.status === 'draft'
                  "
                  size="small"
                  type="primary"
                  @click.stop="assignmentAction(assignment, 'publish')"
                  >发布</el-button
                >
                <template v-if="assignment.work_mode === 'group'">
                  <el-button
                    v-if="assignment.status === 'draft' && course.status !== 'archived'"
                    size="small"
                    class="assignment-snapshot-entry"
                    @click.stop="emit('edit', assignment, 'roster')"
                    >作业名单</el-button
                  >
                  <div v-else class="assignment-snapshot-entry" @click.stop>
                    <GroupSnapshot
                      :assignment="assignment"
                      :readonly="course.status === 'archived' || !course.group_enabled"
                      trigger-label="作业名单"
                    />
                  </div>
                </template>
                <el-button
                  size="small"
                  type="primary"
                  @click.stop="router.push(`/teacher/assignments/${assignment.id}`)"
                  >查看提交</el-button
                >
              </template>
              <span class="card-chevron">{{
                assignmentCard.isOpen(assignment.id) ? '收起 ▲' : '展开 ▼'
              }}</span>
            </div>
            <div v-if="assignmentCard.isOpen(assignment.id)" class="card-body">
              <p v-if="assignment.assignment_summary" class="assignment-summary">
                <strong>作业摘要</strong> {{ assignment.assignment_summary }}
              </p>
              <template v-if="mode === 'student'">
                <p
                  v-if="assignment.submission_status === 'returned'"
                  class="assignment-return-note"
                >
                  退回原因：{{ assignment.returned_reason || '请打开作业详情查看教师的修改要求' }}
                </p>
                <span class="hint" style="display: block; margin-bottom: 10px">{{
                  Number(assignment.counts_toward_grade ?? 1) === 1
                    ? '满分 ' + assignment.total_score
                    : '不参与评分'
                }}</span>
                <el-button type="primary" @click="emit('open-assignment', assignment.id)"
                  >{{
                    studentAssignmentAction(assignment, deadlines?.get(assignment.id)?.kind)
                  }}
                  →</el-button
                >
              </template>
              <template v-else>
                <RichTextContent
                  :content="assignment.description || '暂无作业说明'"
                  :format="assignment.description_format"
                />
                <RequiredAnswerContent
                  v-if="assignment.required_answer"
                  :questions="assignment.required_questions"
                  :show-answers="false"
                />
                <span class="hint" style="display: block; margin-bottom: 12px"
                  >{{ assignment.work_mode === 'group' ? '分组作业' : '个人作业' }}
                  <template v-if="Number(assignment.counts_toward_grade ?? 1) === 1">
                    · 满分{{ assignment.total_score }}
                  </template>
                  · 学生自行重交{{
                    assignment.allow_resubmit_count === -1
                      ? '不限'
                      : assignment.allow_resubmit_count + '次'
                  }}
                  · {{ assignment.submission_mode === 'append' ? '追加模式' : '覆盖模式' }} ·
                  单文件≤{{
                    assignment.max_file_mb >= 1024 ? '1 GB' : assignment.max_file_mb + ' MB'
                  }}<template v-if="assignment.allowed_extensions">
                    · 限交后缀：{{ formatExtensions(assignment.allowed_extensions) }}</template
                  ><template v-if="Number(assignment.require_preview_image) === 1">
                    <template v-if="Number(assignment.preview_max_count ?? 3) === 1">
                      · 需提交 1 张图片（仅支持jpg/png）
                    </template>
                    <template v-else>
                      · 需提交 1–{{ Number(assignment.preview_max_count ?? 3) }}
                      张图片（仅支持jpg/png）
                    </template>
                  </template></span
                >
                <div class="assignment-actions">
                  <el-button
                    :disabled="course.status === 'archived'"
                    @click="emit('edit', assignment)"
                    >编辑</el-button
                  ><el-button
                    :disabled="course.status === 'archived'"
                    @click="emit('edit', assignment, 'copy')"
                    >复制</el-button
                  ><el-button
                    v-if="assignment.status === 'draft' && course.course_type !== 'temporary'"
                    type="primary"
                    :disabled="course.status === 'archived'"
                    @click="assignmentAction(assignment, 'publish')"
                    >发布</el-button
                  ><el-button
                    v-if="assignment.status === 'published'"
                    type="warning"
                    :disabled="course.status === 'archived'"
                    @click="assignmentAction(assignment, 'close')"
                    >关闭</el-button
                  ><el-button
                    v-if="
                      assignment.status === 'closed' &&
                      (assignment.work_mode !== 'group' || course.group_enabled)
                    "
                    type="primary"
                    :disabled="course.status === 'archived'"
                    @click="assignmentAction(assignment, 'publish')"
                    >重新发布</el-button
                  ><el-button
                    type="primary"
                    @click="router.push(`/teacher/assignments/${assignment.id}`)"
                    >查看提交</el-button
                  ><el-button
                    type="danger"
                    text
                    :disabled="course.status === 'archived'"
                    @click="assignmentAction(assignment, 'delete')"
                    >删除</el-button
                  >
                </div>
              </template>
            </div>
          </article></template
        ></template
      >
    </div>
    <div v-else-if="mode === 'teacher' || loaded" class="empty">
      {{ mode === 'student' ? '老师还没有发布作业。' : '还没有作业，创建后可发布给学生。' }}
    </div>
  </div>
</template>

<style scoped>
.history-toggle {
  width: 100%;
  padding: 13px 18px;
  border: 1px solid var(--color-border);
  background: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font: inherit;
  border-radius: 10px;
  cursor: pointer;
  text-align: left;
  margin: 12px 0;
}
.assignment-card.nearest-card {
  border: 1px solid var(--el-color-primary-light-5);
  border-left: 4px solid var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.nearest-card .card-head {
  background: var(--el-color-primary-light-9);
}
.nearest-card .card-title {
  font-weight: 700;
  color: var(--el-color-primary);
}
.badge.submission-state-overdue {
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
}
.nearest-card .deadline-notice.warning {
  color: var(--el-color-warning-dark-2);
}
.assignment-summary {
  margin: 0 0 10px;
  color: var(--color-text-secondary);
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.assignment-summary strong {
  margin-right: 8px;
}

.assignment-snapshot-entry:is(.el-button),
.assignment-snapshot-entry > :deep(.el-button) {
  --el-button-size: 24px;
  --el-button-text-color: var(--color-primary);
  --el-button-border-color: var(--color-border);
  --el-button-bg-color: var(--color-surface-subtle);
  margin: 0;
  padding: 0 8px;
  font-size: 12px;
  font-weight: 600;
}

.assignment-return-note {
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--color-warning-bg);
  color: var(--color-warning-fg);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.deadline-notice {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  padding: 6px 10px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
}
.deadline-notice.warning {
  color: var(--color-warning-fg);
  background: var(--color-warning-bg);
  border: 1px solid var(--color-warning-border);
}
.deadline-notice.late {
  color: var(--color-danger-fg);
  background: var(--color-danger-bg);
  border: 1px solid var(--color-danger-border);
}
.card-title small {
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 400;
}
</style>
