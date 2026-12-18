<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { isDialogDismissal } from '../../_shared/web/shared/ui/interaction/dialog.js'
import GroupCard from '../../_shared/web/shared/business/groups/GroupCard.vue'
import { useRefresh } from '../../_shared/web/shared/ui/list/useRefresh.js'

const props = defineProps({
  courseId: [Number, String],
  teacher: Boolean,
  readonly: Boolean,
  active: { type: Boolean, default: true },
})
const emit = defineEmits(['changed', 'state', 'pending-count'])
const data = ref(null)
const busy = ref(false)
const error = ref('')
const form = ref({})
const sizeMode = ref('range')
const inviting = ref(false)
const search = ref('')
const endpoint = computed(() => '/courses/' + props.courseId + '/group-formation')
const own = computed(() => data.value?.own[0])
const leads = computed(() => own.value?.leader_id === data.value?.user_id)
const full = computed(() => own.value?.members.length >= data.value?.max_size)
const canInvite = computed(() => data.value?.open && leads.value && !props.readonly && !full.value)
watch(canInvite, (value) => {
  if (!value) inviting.value = false
})
const pendingGroups = computed(
  () =>
    new Map(
      data.value.requests.map((row) => [
        row.group_id,
        row.kind === 'invite' ? '已收到邀请' : '已申请',
      ]),
    ),
)
const candidates = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  const pending = new Map(
    data.value.requests
      .filter((r) => r.group_id === own.value.id)
      .map((r) => [r.student_id, r.kind]),
  )
  return data.value.ungrouped
    .filter((row) => [row.name, row.username].some((v) => v?.toLowerCase().includes(keyword)))
    .map((row) => ({ ...row, pending: pending.get(row.id) }))
})
function openInvites() {
  search.value = ''
  inviting.value = true
}
async function confirmChange(member) {
  const group = own.value
  const url = endpoint.value
  const action = member ? 'transfer' : 'leave'
  const title = member ? '移交组长' : '退出小组'
  const effect = !leads.value
    ? ''
    : group.members.length === 1
      ? '退出后该小组将解散。'
      : '退出后由其他有效组员接任组长，若无人可接任则解散小组。'
  try {
    await ElMessageBox.confirm(
      member
        ? '确定将组长移交给' + member.name + '（' + member.username + '）吗？'
        : '确定退出「' + group.name + '」吗？' + effect,
      title,
      { confirmButtonText: member ? '确认移交' : '确认退出', cancelButtonText: '取消' },
    )
    if (url === endpoint.value && group.id === own.value?.id)
      await act(action, { group_id: group.id, ...(member ? { student_id: member.id } : {}) })
  } catch (problem) {
    if (!isDialogDismissal(problem)) ElMessage.error(messageOf(problem))
  }
}
const states = { inactive: '未开放', open: '开放组队', review: '已停止学生组队', locked: '已锁定' }
const eligibleCount = computed(() => data.value?.eligible_count ?? 0)
const formationState = computed(() => data.value?.state)
const switchLabel = computed(
  () =>
    ({
      inactive: '开始学生组队',
      open: '停止学生组队',
    })[formationState.value] ?? '重新开放组队',
)
const ruleChanged = computed(
  () =>
    form.value.min_size !== data.value?.min_size ||
    (sizeMode.value === 'fixed' ? form.value.min_size : form.value.max_size) !==
      data.value?.max_size ||
    sizeMode.value !== (data.value?.min_size === data.value?.max_size ? 'fixed' : 'range'),
)
const lockBlocked = computed(() => data.value?.grouping_issue ?? '')
const rangeImpossible = computed(() => {
  const { min_size: min, max_size: max } = form.value
  return (
    sizeMode.value === 'range' &&
    min > 0 &&
    max > min &&
    Math.ceil(eligibleCount.value / max) > Math.floor(eligibleCount.value / min)
  )
})
function display(value) {
  data.value = value
  form.value = { min_size: value.min_size, max_size: value.max_size }
  sizeMode.value = value.min_size === value.max_size ? 'fixed' : 'range'
  emit('state', value.state)
  if (!props.teacher) emit('pending-count', Number(value.pending_action_count) || 0, props.courseId)
}

let readSequence = 0
async function load() {
  if (busy.value) return
  const sequence = ++readSequence
  const url = endpoint.value
  error.value = ''
  try {
    const result = await api.get(url)
    if (url === endpoint.value && sequence === readSequence) display(result.data)
  } catch (problem) {
    if (url === endpoint.value && sequence === readSequence) error.value = messageOf(problem)
  }
}
watch(endpoint, load, { immediate: props.teacher })
if (!props.teacher) useRefresh(load, { active: () => props.active, minInterval: 15000 })
defineExpose({ load })

async function act(action, fields = {}) {
  if (busy.value || props.readonly) return
  const url = endpoint.value
  busy.value = true
  readSequence += 1
  try {
    const result = await api.post(url, { action, ...fields })
    if (url !== endpoint.value) return
    display(result.data)
    emit('changed')
    ElMessage.success(action === 'invite' ? '已发送邀请' : '已保存')
  } catch (problem) {
    ElMessage.error(messageOf(problem))
    busy.value = false
    if (url === endpoint.value) await load()
  } finally {
    busy.value = false
  }
}

async function promptAction(action, label, key, fields = {}, required = true) {
  try {
    const { value } = await ElMessageBox.prompt(label, '课程组队', {
      inputValidator: (value) => !required || !!value?.trim() || '请填写内容',
    })
    await act(action, { ...fields, [key]: value })
  } catch (problem) {
    if (!isDialogDismissal(problem)) ElMessage.error(messageOf(problem))
  }
}

function openFormation() {
  const min = form.value.min_size
  const max = sizeMode.value === 'fixed' ? min : form.value.max_size
  if (
    !Number.isSafeInteger(min) ||
    !Number.isSafeInteger(max) ||
    min < 1 ||
    (sizeMode.value === 'range' && min >= max)
  ) {
    ElMessage.warning(
      sizeMode.value === 'fixed' ? '请填写有效的每组人数' : '最多人数须大于最少人数',
    )
    return
  }
  return act(formationState.value === 'open' ? 'save_rules' : 'open', {
    min_size: min,
    max_size: max,
  })
}

async function stopFormation() {
  try {
    await ElMessageBox.confirm(
      '停止后，学生仍可查看小组，但不能自行变更分组。待处理的申请和邀请会结束。',
      '停止学生组队',
      { confirmButtonText: '停止组队', cancelButtonText: '取消' },
    )
    await act('review')
  } catch (problem) {
    if (!isDialogDismissal(problem)) ElMessage.error(messageOf(problem))
  }
}

function toggleFormation() {
  if (formationState.value === 'open') return stopFormation()
  if (formationState.value === 'inactive') return openFormation()
  return act('open')
}

function completeFormation() {
  return act('lock')
}
</script>

<template>
  <section class="panel formation">
    <p v-if="error" role="alert">{{ error }} <el-button @click="load">重试</el-button></p>
    <template v-else-if="data">
      <div class="formation-head">
        <h3>{{ teacher ? '学生组队' : '我的小组' }}</h3>
        <el-tag
          :type="data.state === 'open' ? 'success' : 'info'"
          :class="{ 'status-neutral': data.state !== 'open' }"
          >{{ states[data.state] }}</el-tag
        >
        <el-button v-if="!teacher || !$slots['group-actions']" text @click="load">刷新</el-button>
      </div>
      <p v-if="data.state !== 'inactive'" class="hint">
        {{
          data.min_size === data.max_size
            ? '固定 ' + data.min_size + ' 人／组'
            : '每组 ' + data.min_size + '–' + data.max_size + ' 人'
        }}
      </p>
      <template v-if="teacher">
        <p class="formation-totals">
          已组队 {{ data.own.reduce((total, group) => total + group.members.length, 0) }} 人 ·
          未组队 {{ data.ungrouped.length }} 人 · 待补员
          {{ data.own.filter((group) => group.members.length < data.min_size).length }} 组
        </p>
        <el-form
          class="formation-rules"
          inline
          :disabled="busy || readonly || ['review', 'locked'].includes(data.state)"
        >
          <el-form-item label="分组人数">
            <el-radio-group v-model="sizeMode">
              <el-radio value="fixed">固定人数</el-radio>
              <el-radio value="range">人数范围</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item :label="sizeMode === 'fixed' ? '每组人数' : '最少人数'">
            <el-input-number v-model="form.min_size" :min="1" />
          </el-form-item>
          <el-form-item v-if="sizeMode === 'range'" label="最多人数">
            <el-input-number v-model="form.max_size" :min="1" />
          </el-form-item>
          <el-form-item>
            <el-button
              class="formation-save"
              :disabled="busy || readonly || data.state !== 'open' || !ruleChanged"
              @click="openFormation"
              >保存规则</el-button
            >
          </el-form-item>
        </el-form>
        <p
          v-if="sizeMode === 'fixed' && form.min_size > 0 && eligibleCount % form.min_size"
          class="hint"
        >
          当前 {{ eligibleCount }} 名学生无法全部按 {{ form.min_size }} 人成组，可改用人数范围。
        </p>
        <p v-if="rangeImpossible" class="hint">
          当前 {{ eligibleCount }} 名学生无法全部按此人数范围成组，请调整人数规则。
        </p>
      </template>
      <template v-else>
        <div :class="{ 'student-columns': own }">
          <GroupCard v-if="own" :group="own" aria-label="本组成员">
            <template v-if="data.open && leads && !readonly" #header>
              <el-button
                size="small"
                :disabled="busy"
                @click="
                  promptAction(
                    'rename',
                    '填写新名称，留空时仅显示编号',
                    'name',
                    { group_id: own.id },
                    false,
                  )
                "
                >改组名</el-button
              >
            </template>
            <template v-if="data.open && leads && !readonly" #actions="{ member }">
              <el-button
                v-if="member.id !== data.user_id"
                size="small"
                text
                :disabled="busy"
                @click="confirmChange(member)"
                >移交组长</el-button
              >
            </template>
            <div v-if="data.open && !readonly" class="formation-actions">
              <el-button :disabled="busy" @click="confirmChange()">退出小组</el-button>
              <el-button
                v-if="leads"
                type="primary"
                :disabled="busy || full"
                @click="openInvites"
                >{{ full ? '小组已满' : '邀请同学' }}</el-button
              >
            </div>
          </GroupCard>
          <section v-if="!own || data.requests.length || (leads && data.open)">
            <p v-if="!own">你还没有加入小组。</p>
            <template v-if="data.open && !own">
              <el-button
                type="primary"
                :disabled="busy"
                @click="
                  promptAction('create', '填写小组名称（可选），编号由系统分配', 'name', {}, false)
                "
                >创建小组</el-button
              >
              <h4 v-if="data.available.length">正在招募的小组</h4>
              <div v-for="group in data.available" :key="group.id" class="formation-row">
                <span
                  >{{ group.name }} · 组长 {{ group.leader_name }} · {{ group.size }}/{{
                    data.max_size
                  }}
                  人</span
                >
                <el-button
                  :disabled="busy || !!pendingGroups.get(group.id)"
                  @click="act('request', { group_id: group.id })"
                >
                  {{ pendingGroups.get(group.id) || '申请加入' }}
                </el-button>
              </div>
            </template>
            <h4 v-if="data.requests.length || (leads && data.open)">申请与邀请</h4>
            <p v-if="leads && data.open && !data.requests.length" class="hint">
              暂无待处理的申请或邀请
            </p>
            <div v-for="row in data.requests" :key="row.id" class="formation-row">
              <span v-if="leads"
                >{{ row.kind === 'invite' ? '已邀请' : '申请加入' }} · {{ row.student_name }}
                {{ row.student_username }}</span
              >
              <span v-else
                >{{ row.kind === 'invite' ? '收到邀请' : '已申请' }} · {{ row.group_name }} · 组长
                {{ row.leader_name }}</span
              >
              <template
                v-if="
                  row.kind === 'invite'
                    ? row.student_id === data.user_id
                    : leads && row.group_id === own?.id
                "
              >
                <el-button :disabled="busy" @click="act('accept', { request_id: row.id })"
                  >同意</el-button
                >
                <el-button :disabled="busy" @click="act('reject', { request_id: row.id })"
                  >拒绝</el-button
                >
              </template>
              <small v-else>等待处理</small>
            </div>
          </section>
        </div>
        <el-dialog
          v-if="canInvite"
          v-model="inviting"
          title="邀请同学"
          width="min(520px, 94vw)"
          append-to-body
        >
          <p>{{ own.name }} · {{ own.members.length }}/{{ data.max_size }} 人</p>
          <el-input v-model="search" clearable placeholder="输入姓名或学号搜索" />
          <div class="invite-list">
            <p v-if="!candidates.length" class="hint">
              {{ data.ungrouped.length ? '没有匹配的同学' : '暂无可邀请的同学' }}
            </p>
            <div v-for="row in candidates" :key="row.id" class="formation-row">
              <span>{{ row.name }} · {{ row.username }}</span>
              <el-button
                size="small"
                :disabled="busy || !!row.pending"
                @click="act('invite', { group_id: own.id, student_id: row.id })"
                >{{
                  row.pending === 'invite' ? '已邀请' : row.pending ? '已申请' : '发送邀请'
                }}</el-button
              >
            </div>
          </div>
        </el-dialog>
      </template>
    </template>
    <p v-else>正在加载组队信息…</p>
  </section>
  <template v-if="teacher">
    <div class="toolbar">
      <div v-if="$slots['group-actions']" class="formation-management">
        <slot name="group-actions" :busy="busy" />
      </div>
      <div class="formation-controls">
        <el-button
          :type="formationState === 'inactive' || formationState === 'open' ? 'primary' : 'default'"
          :disabled="!data || busy || readonly"
          @click="toggleFormation"
          >{{ switchLabel }}</el-button
        >
        <el-button
          type="primary"
          :disabled="busy || readonly || formationState !== 'review' || !!lockBlocked"
          @click="completeFormation"
          >锁定分组</el-button
        >
      </div>
    </div>
    <p v-if="lockBlocked" class="hint formation-lock-hint">{{ lockBlocked }}</p>
  </template>
</template>

<style scoped>
.formation-management {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.formation-management :slotted(.el-button) {
  margin: 0;
}
.formation-controls {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-left: auto;
}
.formation-controls :deep(.el-button),
.formation-save {
  margin: 0;
  font-weight: 600;
}
.formation-controls :deep(.el-button.is-disabled),
.formation-save.is-disabled {
  color: var(--color-text-secondary);
  background: var(--color-neutral-bg);
  border-color: var(--color-border);
}
.formation-lock-hint {
  margin: 0 0 10px;
  text-align: right;
}
.formation-rules :deep(.el-radio) {
  --el-radio-text-color: var(--color-text-secondary);
  --el-radio-input-border-color: var(--color-border-control);
  --el-radio-input-border-color-hover: var(--color-primary);
  --el-color-primary: var(--color-primary);
}
.formation-rules :deep(.el-radio.is-checked .el-radio__label) {
  color: var(--color-primary);
}
.formation-rules :deep(.el-radio.is-checked .el-radio__inner) {
  border-color: var(--color-primary);
  background: var(--color-primary);
}
.formation {
  margin-bottom: 14px;
}
.formation-head,
.formation-actions,
.formation-row {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}
.formation-head h3 {
  margin: 0;
}
.student-columns {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: 24px;
  align-items: start;
}
.student-columns h4 {
  margin: 0 0 12px;
}
.formation-actions {
  margin-top: 14px;
  justify-content: space-between;
}
.invite-list {
  margin-top: 12px;
  max-height: 45vh;
  overflow: auto;
}
.formation-row span {
  overflow-wrap: anywhere;
}
@media (max-width: 900px) {
  .student-columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
.formation-row {
  padding: 8px 0;
  border-top: 1px solid var(--color-border);
}
.formation-row span {
  flex: 1;
}
</style>
