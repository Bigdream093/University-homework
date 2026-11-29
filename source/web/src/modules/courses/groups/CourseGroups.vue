<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../../shared/base/api/apiRequest.js'
import { isDialogDismissal } from '../../../shared/ui/interaction/dialog.js'
import GroupMemberList from '../../../shared/business/groups/GroupMemberList.vue'

const props = defineProps({ courseId: [Number, String], teacher: Boolean, readonly: Boolean })
const emit = defineEmits(['changed', 'state'])
const data = ref(null)
const busy = ref(false)
const error = ref('')
const form = ref({})
const sizeMode = ref('range')
const student = ref(null)
const endpoint = computed(() => '/courses/' + props.courseId + '/group-formation')
const own = computed(() => data.value?.own[0])
const leads = computed(() => own.value?.leader_id === data.value?.user_id)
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
}

async function load() {
  const url = endpoint.value
  error.value = ''
  try {
    const result = await api.get(url)
    if (url === endpoint.value) display(result.data)
  } catch (problem) {
    if (url === endpoint.value) error.value = messageOf(problem)
  }
}
watch(endpoint, load, { immediate: true })
defineExpose({ load })

async function act(action, fields = {}) {
  if (busy.value || props.readonly) return
  const url = endpoint.value
  busy.value = true
  try {
    const result = await api.post(url, { action, ...fields })
    if (url !== endpoint.value) return
    display(result.data)
    emit('changed')
    student.value = null
    ElMessage.success('已保存')
  } catch (problem) {
    ElMessage.error(messageOf(problem))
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
          :class="{ 'formation-open': data.state === 'open' }"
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
        <template v-if="own">
          <section class="formation-roster" aria-label="本组成员">
            <div class="formation-roster-head">
              <h4>{{ own.name }}</h4>
              <span class="hint">{{ own.members.length }} 人</span>
            </div>
            <GroupMemberList :members="own.members" :leader-id="own.leader_id" />
          </section>
          <div v-if="data.open" class="formation-actions">
            <el-button
              :disabled="busy"
              @click="
                promptAction('leave', '请输入退出原因', 'reason', { group_id: own.id }, false)
              "
              >退出小组</el-button
            >
            <template v-if="leads">
              <el-button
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
              <el-select
                v-model="student"
                placeholder="选择邀请对象或继任组长"
                aria-label="选择学生"
              >
                <el-option
                  v-for="row in [
                    ...data.ungrouped,
                    ...own.members.filter((item) => item.id !== data.user_id),
                  ]"
                  :key="row.id"
                  :label="row.name"
                  :value="row.id"
                />
              </el-select>
              <el-button
                :disabled="busy || !data.ungrouped.some((row) => row.id === student)"
                @click="act('invite', { group_id: own.id, student_id: student })"
                >发送邀请</el-button
              >
              <el-button
                :disabled="busy || !own.members.some((row) => row.id === student)"
                @click="act('transfer', { group_id: own.id, student_id: student })"
                >移交组长</el-button
              >
            </template>
          </div>
        </template>
        <p v-else>你还没有加入小组。</p>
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
            <span>{{ group.name }} · {{ group.size }}/{{ data.max_size }} 人</span>
            <el-button
              :disabled="
                busy ||
                data.requests.some((row) => row.kind === 'request' && row.group_id === group.id)
              "
              @click="act('request', { group_id: group.id })"
            >
              {{
                data.requests.some((row) => row.kind === 'request' && row.group_id === group.id)
                  ? '已申请'
                  : '申请加入'
              }}
            </el-button>
          </div>
        </template>
        <h4 v-if="data.requests.length">申请与邀请</h4>
        <div v-for="row in data.requests" :key="row.id" class="formation-row">
          <span
            >{{ row.kind === 'invite' ? '邀请' : '申请' }} · {{ row.group_name }} ·
            {{ row.student_name }}</span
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
          :color="
            formationState === 'inactive' || formationState === 'open' ? '#24584d' : undefined
          "
          :disabled="!data || busy || readonly"
          @click="toggleFormation"
          >{{ switchLabel }}</el-button
        >
        <el-button
          type="primary"
          color="#24584d"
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
  color: #68736e;
  background: #f1f3f2;
  border-color: #d8dfdb;
}
.formation-lock-hint {
  margin: 0 0 10px;
  text-align: right;
}
.formation-open {
  --el-tag-bg-color: #e8f5ef;
  --el-tag-border-color: #d2e8dd;
  --el-tag-text-color: #24584d;
}
.formation-rules :deep(.el-radio) {
  --el-radio-text-color: #68736e;
  --el-radio-input-border-color: #9daaa4;
  --el-radio-input-border-color-hover: #24584d;
  --el-color-primary: #24584d;
}
.formation-rules :deep(.el-radio.is-checked .el-radio__label) {
  color: #24584d;
}
.formation-rules :deep(.el-radio.is-checked .el-radio__inner) {
  border-color: #24584d;
  background: #24584d;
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
.formation-actions .el-select {
  width: min(260px, 100%);
}
.formation-roster {
  margin: 14px 0;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #f7faf8;
}
.formation-roster-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 10px;
}
.formation-roster-head h4 {
  margin: 0;
}
.formation-row {
  padding: 8px 0;
  border-top: 1px solid var(--line);
}
.formation-row span {
  flex: 1;
}
</style>
