<script setup>
import { ref, computed, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
const props = defineProps({
  groups: Array,
  students: Array,
  designated: Boolean,
  saving: Boolean,
  assignment: Object,
  noDeadline: Boolean,
})
const emit = defineEmits(['confirm'])
const visible = ref(false),
  publishing = ref(false),
  rows = ref([])
const beforeRevision = ref(null)
const reviewing = computed(() => publishing.value && !beforeRevision.value)
const editing = ref(-1),
  draft = ref(null),
  sameLeader = ref(true),
  editor = ref(null)
const assigned = computed(() => new Set(rows.value.flatMap((g) => g.member_ids)))
const missing = computed(() => props.students.filter((m) => !assigned.value.has(m.id)))
const studentsById = computed(() => new Map(props.students.map((m) => [m.id, m])))

const duplicateNames = computed(() => {
  const seen = new Set(),
    duplicates = new Set()
  for (const { name } of props.students) {
    if (seen.has(name)) duplicates.add(name)
    seen.add(name)
  }
  return duplicates
})
function label(id) {
  const m = studentsById.value.get(id)
  if (!m) return '已离课'
  return duplicateNames.value.has(m.name) ? m.name + '（' + m.username + '）' : m.name
}
const candidates = computed(() =>
  props.students
    .filter((m) => !draft.value.member_ids.includes(m.id))
    .map((m) => {
      const source = rows.value.find((g, i) => i !== editing.value && g.member_ids.includes(m.id))
      return { id: m.id, text: m.name + '（' + m.username + '） · ' + (source?.name || '待分组') }
    }),
)
function copy(g) {
  return { ...g, member_ids: [...g.member_ids] }
}
function open(roster, publish = false) {
  publishing.value = publish
  beforeRevision.value = null
  rows.value = roster.map(copy)
  draft.value = null
  visible.value = true
}
function revise() {
  beforeRevision.value = rows.value
  rows.value = rows.value.map(copy)
}
function cancel() {
  if (beforeRevision.value) {
    rows.value = beforeRevision.value
    beforeRevision.value = null
    draft.value = null
  } else visible.value = false
}
async function edit(i) {
  editing.value = i
  let n = rows.value.length + 1
  while (rows.value.some((g) => g.name === '第 ' + n + ' 组')) n++
  draft.value = rows.value[i]
    ? copy(rows.value[i])
    : { name: '第 ' + n + ' 组', member_ids: [], leader_id: null, submitter_id: null }
  sameLeader.value = draft.value.leader_id === draft.value.submitter_id
  await nextTick()
  editor.value?.[0]?.scrollIntoView({ block: 'nearest' })
}
function repair(g) {
  if (!g.member_ids.includes(g.leader_id)) g.leader_id = g.member_ids[0] ?? null
  if (!g.member_ids.includes(g.submitter_id)) g.submitter_id = g.leader_id
}
function addMember(id) {
  draft.value.member_ids.push(id)
  repair(draft.value)
}
function removeMember(id) {
  const g = draft.value
  g.member_ids = g.member_ids.filter((m) => m !== id)
  repair(g)
}
function deleteGroup(i) {
  rows.value.splice(i, 1)
  draft.value = null
}
function finish() {
  const g = draft.value
  g.name = g.name.trim()
  if (!g.name || rows.value.some((row, i) => i !== editing.value && row.name === g.name))
    return ElMessage.warning('请填写不重复的小组名称')
  if (!g.member_ids.length) return ElMessage.warning('请添加组员或删除空组')
  if (sameLeader.value) g.submitter_id = g.leader_id
  // 跨组调动只在完成时生效，取消单组编辑不会改变其他组。
  const moved = new Set(g.member_ids)
  for (const row of rows.value) {
    row.member_ids = row.member_ids.filter((id) => !moved.has(id))
    repair(row)
  }
  rows.value[editing.value] = g
  draft.value = null
}
function confirm() {
  const names = new Set()
  for (const g of rows.value) {
    g.name = g.name.trim()
    if (!g.name || names.has(g.name)) return ElMessage.warning('请填写不重复的小组名称')
    names.add(g.name)
    if (!g.member_ids.length) return ElMessage.warning(g.name + ' 为空组，请添加学生或删除空组')
    if (
      !g.member_ids.includes(g.leader_id) ||
      (props.designated && !g.member_ids.includes(g.submitter_id))
    )
      return ElMessage.warning('请检查组长与提交人')
    if (g.member_ids.some((id) => !studentsById.value.has(id)))
      return ElMessage.warning('请移除已离课成员或恢复课程分组')
  }
  if (!rows.value.length || missing.value.length) return ElMessage.warning('请先完成全班分组')

  if (beforeRevision.value) {
    beforeRevision.value = null
    return
  }
  emit('confirm', rows.value, publishing.value)
  visible.value = false
}
defineExpose({ open })
</script>
<template>
  <el-dialog
    v-model="visible"
    :title="reviewing ? '确认发布分组作业' : '本次作业分组名单'"
    width="min(920px,96vw)"
    top="7vh"
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
  >
    <h3 v-if="reviewing">{{ assignment.title }}</h3>
    <div class="toolbar">
      <strong>共 {{ rows.length }} 组 · {{ students.length }} 人</strong>
      <template v-if="reviewing">
        <span>{{ designated ? '指定成员提交' : '任一组员提交' }}</span>
        <span>{{ noDeadline ? '不设截止时间' : '截止 ' + assignment.deadline }}</span>
        <span>{{
          assignment.counts_toward_grade ? '满分 ' + assignment.total_score + ' 分' : '不参与评分'
        }}</span>
      </template>
      <template v-else>
        <el-button link type="primary" :disabled="!!draft" @click="rows = groups.map(copy)"
          >恢复课程分组</el-button
        >
        <el-button plain type="primary" :disabled="!!draft" @click="edit(rows.length)"
          >＋ 新增小组</el-button
        >
      </template>
    </div>
    <p v-if="missing.length" class="missing">
      待分组（{{ missing.length }}）{{ missing.map((m) => label(m.id)).join('、') }}
    </p>
    <div class="roster-scroll">
      <table>
        <thead>
          <tr>
            <th>小组名称</th>
            <th class="members">成员</th>
            <th v-if="!reviewing">人数</th>
            <th v-if="!reviewing">组长</th>
            <th v-if="designated">提交人</th>
            <th v-if="!reviewing">操作</th>
          </tr>
        </thead>
        <tbody>
          <template
            v-for="(g, i) in draft && editing === rows.length ? [...rows, draft] : rows"
            :key="i"
          >
            <tr v-if="draft && editing === i">
              <td :colspan="designated ? 6 : 5" class="edit-cell">
                <div ref="editor" class="editor">
                  <label
                    >小组名称<el-input
                      v-model="draft.name"
                      maxlength="100"
                      :aria-label="'第' + (i + 1) + '组名称'"
                  /></label>
                  <div class="field">
                    <span class="field-name">成员</span>
                    <el-tag
                      v-for="id in draft.member_ids"
                      :key="id"
                      closable
                      :title="studentsById.get(id)?.username"
                      @close="removeMember(id)"
                      >{{ label(id) }}</el-tag
                    >
                    <el-select
                      :model-value="null"
                      filterable
                      placeholder="添加成员 · 姓名或学号"
                      aria-label="添加成员"
                      @change="addMember"
                    >
                      <el-option
                        v-for="m in candidates"
                        :key="m.id"
                        :label="m.text"
                        :value="m.id"
                      />
                    </el-select>
                  </div>
                  <div class="field">
                    <span class="field-name">组长</span>
                    <el-select v-model="draft.leader_id" aria-label="组长"
                      ><el-option
                        v-for="id in draft.member_ids"
                        :key="id"
                        :value="id"
                        :label="label(id)"
                    /></el-select>
                    <template v-if="designated"
                      ><span class="submit-label">提交人</span
                      ><el-checkbox v-model="sameLeader">同组长</el-checkbox>
                      <el-select
                        v-if="!sameLeader"
                        v-model="draft.submitter_id"
                        aria-label="指定提交人"
                        ><el-option
                          v-for="id in draft.member_ids"
                          :key="id"
                          :value="id"
                          :label="label(id)" /></el-select
                    ></template>
                  </div>
                  <div class="actions">
                    <el-button
                      v-if="i < rows.length"
                      link
                      type="danger"
                      :disabled="rows.length === 1"
                      @click="deleteGroup(i)"
                      >删除小组</el-button
                    >
                    <el-button size="small" @click="draft = null">取消</el-button
                    ><el-button size="small" type="primary" @click="finish">完成</el-button>
                  </div>
                </div>
              </td>
            </tr>
            <tr v-else class="roster-line">
              <td>{{ g.name }}</td>
              <td>
                <span
                  v-for="(id, j) in g.member_ids"
                  :key="id"
                  :title="studentsById.get(id)?.username"
                  >{{ j ? '、' : '' }}{{ label(id) }}</span
                ><span v-if="!g.member_ids.length" class="missing">空组</span>
              </td>
              <td v-if="!reviewing">{{ g.member_ids.length }}</td>
              <td v-if="!reviewing">{{ g.leader_id ? label(g.leader_id) : '—' }}</td>
              <td v-if="designated">{{ g.submitter_id ? label(g.submitter_id) : '—' }}</td>
              <td v-if="!reviewing">
                <el-button link type="primary" :disabled="!!draft" @click="edit(i)">编辑</el-button>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <template #footer
      ><div class="actions">
        <span v-if="reviewing"
          >发布后将固定本次作业分组名单{{ designated ? '，仍可更换指定提交人' : '' }}。</span
        >
        <span v-else>名单调整仅对本次作业生效，不影响课程分组。</span>
        <el-button v-if="reviewing" @click="revise">修改名单</el-button>
        <el-button :disabled="!!draft" @click="cancel">取消</el-button>
        <el-button type="primary" :disabled="saving || !!draft" @click="confirm">{{
          reviewing ? '确认发布' : beforeRevision ? '完成调整' : '确定'
        }}</el-button>
      </div></template
    >
  </el-dialog>
</template>
<style scoped>
.toolbar,
.actions,
.field,
label {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.toolbar {
  margin: 4px 0 16px;
}
.toolbar .el-button:first-of-type {
  margin-left: auto;
}
.actions {
  justify-content: flex-end;
}
.actions span,
.actions .el-button--danger {
  margin-right: auto;
}
.actions span {
  font-size: 13px;
  text-align: left;
  color: var(--el-text-color-secondary);
}
.el-button + .el-button {
  margin: 0;
}
h3 {
  margin: 0 0 12px;
  overflow-wrap: anywhere;
}
.missing {
  color: var(--el-color-warning-dark-2);
  max-height: 64px;
  overflow: auto;
}
.roster-scroll {
  max-height: 50vh;
  overflow: auto;
}
table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  min-width: 575px;
  text-align: left;
  line-height: 1.6;
}
th,
td {
  padding: 10px 8px;
  height: 46px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  overflow-wrap: anywhere;
}
th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--color-surface-subtle);
  color: var(--color-text-secondary);
  font-weight: 600;
  white-space: nowrap;
}
.members {
  width: 40%;
}
.edit-cell {
  background: var(--el-color-primary-light-9);
  padding: 16px;
}
.editor {
  display: grid;
  gap: 14px;
  scroll-margin-top: 54px;
}
.el-input {
  width: 260px;
}
.el-select {
  width: 185px;
}
.field-name {
  width: 4em;
}
.submit-label {
  margin-left: 12px;
}
@media (max-width: 650px) {
  .actions span {
    width: 100%;
  }
  .editor {
    width: 78vw;
    position: sticky;
    left: 12px;
  }
}
</style>
