<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { isDialogDismissal } from '../../_shared/web/shared/ui/interaction/dialog.js'
import { useRefresh } from '../../_shared/web/shared/ui/list/useRefresh.js'
import CourseGroups from './CourseGroups.vue'
import GroupMemberList from '../../_shared/web/shared/business/groups/GroupMemberList.vue'
const formation = ref(null)
const formationState = ref('inactive')
const props = defineProps({ courseId: [String, Number], readonly: Boolean, embedded: Boolean })
const groups = ref([]),
  students = ref([]),
  dialog = ref(false),
  saving = ref(false),
  form = ref({})
const selectedMembers = computed(() =>
  students.value.filter((student) => form.value.member_ids?.includes(student.id)),
)
function otherGroup(student) {
  return groups.value.find(
    (group) =>
      group.id !== form.value.id && group.members.some((member) => member.id === student.id),
  )
}
function toggleMember(student, checked) {
  if (saving.value || props.readonly || otherGroup(student)) return
  form.value.member_ids = checked
    ? [...new Set([...(form.value.member_ids || []), student.id])]
    : (form.value.member_ids || []).filter((id) => id !== student.id)
}
watch(
  () => form.value.member_ids,
  (ids) => {
    if (form.value.leader_id && !ids?.includes(form.value.leader_id)) {
      form.value.leader_id = null
      ElMessage.warning('已移除原组长，请重新选择组长')
    }
  },
)
async function load() {
  try {
    const [groupsResponse, studentsResponse] = await Promise.all([
      api.get('/courses/' + props.courseId + '/groups'),
      api.get('/courses/' + props.courseId + '/students'),
    ])
    groups.value = groupsResponse.data
    students.value = studentsResponse.data
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
const ungrouped = computed(() =>
  students.value.filter(
    (student) =>
      !groups.value.some((group) => group.members.some((member) => member.id === student.id)),
  ),
)
function orderedMembers(group) {
  return [...group.members].sort(
    (left, right) =>
      Number(right.id === group.leader_id) - Number(left.id === group.leader_id) ||
      left.username.localeCompare(right.username),
  )
}
function open(group) {
  form.value = group
    ? {
        id: group.id,
        name: group.group_label ?? group.name,
        group_number: group.group_number,
        leader_id: group.leader_id,
        member_ids: group.members.map((member) => member.id),
      }
    : { name: '', leader_id: null, member_ids: [] }
  dialog.value = true
}
async function save() {
  if (saving.value || props.readonly) return
  if (!form.value.member_ids?.length) {
    ElMessage.warning('请选择组员')
    return
  }
  if (!form.value.member_ids.includes(form.value.leader_id)) {
    ElMessage.warning('请从已选组员中选择组长')
    return
  }
  saving.value = true
  try {
    if (form.value.id) await api.put('/groups/' + form.value.id, form.value)
    else await api.post('/courses/' + props.courseId + '/groups', form.value)
    dialog.value = false
    await formation.value?.load()
    await load()
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    saving.value = false
  }
}
async function remove(group) {
  if (props.readonly) return
  try {
    await ElMessageBox.confirm(
      '删除后，组员将回到未分组名单。已发布作业仍使用原快照。',
      '删除「' + group.name + '」？',
      { type: 'warning', confirmButtonText: '删除小组', cancelButtonText: '取消' },
    )
    const reason =
      formationState.value === 'locked'
        ? (await ElMessageBox.prompt('请填写删除原因', '调整当前分组')).value
        : ''
    await api.delete('/groups/' + group.id, { data: { reason } })
    await formation.value?.load()
    await load()
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  }
}
const moving = ref(null)
const destination = ref(null)
function openMove(source, member) {
  moving.value = { source, member }
  destination.value = null
}
async function moveMember() {
  if (!moving.value || !destination.value || saving.value) return
  const { source, member } = moving.value
  saving.value = true
  try {
    const { value: reason } = await ElMessageBox.prompt('请填写调组原因', '调组', {
      inputValidator: (value) => !!value?.trim() || '请填写原因',
    })
    await api.post('/courses/' + props.courseId + '/group-formation', {
      action: 'move',
      student_id: member.id,
      source_group_id: source.id,
      group_id: destination.value,
      reason,
    })
    moving.value = null
    await Promise.all([load(), formation.value?.load()])
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  } finally {
    saving.value = false
  }
}
function refreshAll() {
  return Promise.all([load(), formation.value?.load()])
}
useRefresh(load)
</script>
<template>
  <div>
    <CourseGroups
      ref="formation"
      :course-id="courseId"
      :readonly="readonly"
      teacher
      @changed="load"
      @state="formationState = $event"
    >
      <template #group-actions="{ busy }">
        <el-button type="primary" :disabled="readonly || busy" @click="open()">创建小组</el-button>
        <el-button :disabled="busy" @click="refreshAll">刷新</el-button>
      </template>
    </CourseGroups>
    <section class="group-panel">
      <div class="group-panel-head">
        <b>未分组学生</b><span class="hint">共 {{ ungrouped.length }} 人</span>
      </div>
      <el-table v-if="ungrouped.length" :data="ungrouped" stripe size="default" max-height="360">
        <el-table-column prop="username" label="学号" width="220" />
        <el-table-column prop="name" label="姓名" />
      </el-table>
      <p v-else class="hint" style="margin: 8px 0 2px">所有学生都已分组。</p>
    </section>
    <h3 class="group-list-title">当前课程小组</h3>
    <div class="group-grid">
      <article v-for="group in groups" :key="group.id" class="group-card">
        <div class="group-card-head">
          <div>
            <h4 class="group-title">
              <span v-if="group.group_number != null" class="group-number">
                第 {{ group.group_number }} 组
              </span>
              <span class="group-count">{{ group.members.length }} 人</span>
              <span v-if="group.group_label || group.group_number == null" class="group-name">
                {{ group.group_label || group.name }}
              </span>
            </h4>
          </div>
          <div v-if="!readonly" class="group-card-actions">
            <el-button size="small" @click="open(group)">编辑</el-button>
            <el-button size="small" type="danger" text @click="remove(group)">删除</el-button>
          </div>
        </div>
        <GroupMemberList
          class="group-card-members"
          :members="orderedMembers(group)"
          :leader-id="group.leader_id"
        >
          <template v-if="!readonly && groups.length > 1" #actions="{ member }">
            <el-button size="small" text @click="openMove(group, member)">调组</el-button>
          </template>
        </GroupMemberList>
      </article>
    </div>
    <el-dialog
      :model-value="!!moving"
      title="调整学生小组"
      :append-to-body="embedded"
      @update:model-value="!$event && (moving = null)"
    >
      <p v-if="moving">{{ moving.member.name }} · 当前小组 {{ moving.source.name }}</p>
      <el-select v-model="destination" placeholder="选择目标小组" aria-label="选择目标小组">
        <el-option
          v-for="group in groups.filter((item) => item.id !== moving?.source.id)"
          :key="group.id"
          :label="group.name"
          :value="group.id"
        />
      </el-select>
      <template #footer>
        <el-button :disabled="!destination || saving" type="primary" @click="moveMember"
          >确认调组</el-button
        >
      </template>
    </el-dialog>
    <el-dialog
      v-model="dialog"
      title="课程分组"
      width="min(760px,94vw)"
      top="5vh"
      :append-to-body="embedded"
      :close-on-click-modal="!saving"
      :close-on-press-escape="!saving"
      :show-close="!saving"
      class="group-editor-dialog"
    >
      <el-form label-position="top" :disabled="saving || readonly">
        <el-form-item label="组名（可选）">
          <el-input v-model="form.name" placeholder="留空时仅显示编号" maxlength="100">
            <template #prepend>{{
              form.group_number ? '第 ' + form.group_number + ' 组' : '自动编号'
            }}</template>
          </el-input>
        </el-form-item>
        <el-form-item label="组员">
          <div class="member-picker">
            <div class="member-candidates">
              <div class="member-selected-head"><b>候选成员</b></div>
              <div class="member-list">
                <el-checkbox
                  v-for="student in students"
                  :key="student.id"
                  :model-value="form.member_ids?.includes(student.id)"
                  :disabled="
                    saving ||
                    readonly ||
                    !!otherGroup(student) ||
                    (student.status && student.status !== 'active')
                  "
                  @change="toggleMember(student, $event)"
                >
                  <span class="member-name">{{ student.name }}</span
                  ><span class="member-number">{{ student.username }}</span
                  ><span v-if="otherGroup(student)" class="member-owner">{{
                    otherGroup(student).name
                  }}</span>
                </el-checkbox>
                <p v-if="!students.length" class="hint">课程名单中暂无学生</p>
              </div>
            </div>
            <div class="member-selected">
              <div class="member-selected-head">
                <b>已选 {{ selectedMembers.length }} 人</b>
              </div>
              <div class="member-list">
                <GroupMemberList
                  v-if="selectedMembers.length"
                  :members="selectedMembers"
                  :leader-id="form.leader_id"
                >
                  <template #actions="{ member }">
                    <el-button
                      text
                      type="danger"
                      size="small"
                      :disabled="saving || readonly"
                      :aria-label="'移除 ' + member.name"
                      @click="toggleMember(member, false)"
                      >移除</el-button
                    >
                  </template>
                </GroupMemberList>
                <p v-else class="hint">从左侧名单选择本组成员</p>
              </div>
            </div>
          </div>
        </el-form-item>
        <el-form-item v-if="formationState === 'locked'" label="调整原因"
          ><el-input v-model="form.reason"
        /></el-form-item>
        <el-form-item label="组长 / 默认提交人">
          <el-select
            v-model="form.leader_id"
            placeholder="请选择组长"
            style="width: 100%"
            :disabled="!selectedMembers.length || saving || readonly"
          >
            <el-option
              v-for="student in selectedMembers"
              :key="student.id"
              :label="student.name + '（' + student.username + '）'"
              :value="student.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer
        ><el-button :disabled="saving" @click="dialog = false">取消</el-button
        ><el-button type="primary" :loading="saving" :disabled="saving || readonly" @click="save"
          >保存</el-button
        ></template
      >
    </el-dialog>
  </div>
</template>
<style scoped>
.group-panel {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 14px;
  padding: 16px 18px;
  margin-bottom: 14px;
}
.group-panel-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 10px;
}
.group-panel-head b {
  font-size: 15px;
}
.group-list-title {
  margin: 18px 0 12px;
  color: var(--color-text);
  font-size: 16px;
}
.group-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, max(320px, (100% - 28px) / 3)), 1fr));
  gap: 14px;
}
.group-card {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
}
.group-card-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 10px;
  margin-bottom: 12px;
}
.group-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin: 0;
  color: var(--color-text);
  font-size: 16px;
  line-height: 1.4;
}
.group-number {
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--color-neutral-bg);
  color: var(--color-neutral-fg);
  font-size: 12px;
  white-space: nowrap;
}
.group-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.group-count {
  display: inline-block;
  color: var(--color-text-muted);
  font-weight: 400;
  font-size: 12px;
  white-space: nowrap;
}
.group-card-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}
.group-card-actions :deep(.el-button) {
  margin: 0;
}
.group-card-members {
  grid-template-columns: minmax(0, 1fr);
}
.member-picker {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  width: 100%;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  overflow: hidden;
}
.member-candidates {
  padding: 12px;
  min-width: 0;
}
.member-list {
  height: 240px;
  overflow-y: auto;
  padding-top: 8px;
}
.member-list .el-checkbox {
  display: flex;
  width: 100%;
  margin: 0;
  min-height: 44px;
  height: auto;
  padding: 7px 10px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}
.member-list .el-checkbox + .el-checkbox {
  margin-top: 8px;
}
.member-list .el-checkbox.is-checked {
  border-color: var(--color-primary-border);
  background: var(--color-primary-soft);
}
.member-list :deep(.el-checkbox__label) {
  display: grid;
  gap: 2px;
  min-width: 0;
  line-height: 1.3;
  white-space: normal;
  overflow-wrap: anywhere;
}
.member-name {
  color: var(--color-text);
  font-weight: 600;
}
.member-number {
  color: var(--color-text-muted);
  font-size: 12px;
}
.member-owner {
  font-size: 11px;
  color: var(--color-warning-fg);
}
.member-selected {
  min-width: 0;
  padding: 12px;
  background: var(--color-surface-subtle);
  border-left: 1px solid var(--color-border);
}
.member-selected-head {
  display: flex;
  align-items: center;
  min-height: 32px;
  color: var(--color-primary);
  font-size: 13px;
}
:global(.group-editor-dialog .el-dialog__body) {
  max-height: 72vh;
  overflow-y: auto;
}
@media (max-width: 560px) {
  .member-picker {
    grid-template-columns: minmax(0, 1fr);
  }
  .member-selected {
    border-left: 0;
    border-top: 1px solid var(--color-border);
  }
  .member-list {
    height: 180px;
  }
}
</style>
