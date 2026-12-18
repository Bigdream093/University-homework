<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../base/api/apiRequest.js'
import GroupMemberList from './GroupMemberList.vue'
const props = defineProps({
  assignment: Object,
  readonly: Boolean,
  triggerLabel: { type: String, default: '作业名单' },
})

const editing = ref(null)
const nextSubmitter = ref(null)
const saving = ref(false)
const publishedUnassigned = computed(() => snapshots.value[0]?.published_unassigned)
const dialog = ref(false),
  snapshots = ref([])
async function loadSnapshotData() {
  snapshots.value = (await api.get('/assignments/' + props.assignment.id + '/groups')).data
}
async function openSnapshot() {
  editing.value = null
  try {
    await loadSnapshotData()
    dialog.value = true
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
function startSubmitterEdit(group) {
  editing.value = group.id
  nextSubmitter.value = group.members.some(
    (member) => member.id === group.submitter_id && member.eligible,
  )
    ? group.submitter_id
    : null
}
function memberName(group, id) {
  return group.members.find((member) => member.id === id)?.name || '未指定'
}
async function updateSubmitter(group) {
  if (saving.value) return
  saving.value = true
  try {
    await api.put('/assignment-groups/' + group.id + '/submitter', {
      submitter_id: nextSubmitter.value,
    })
    editing.value = null
    await loadSnapshotData()
    ElMessage.success('已保存提交人')
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <el-button @click.stop="openSnapshot">{{ triggerLabel }}</el-button
  ><el-dialog v-model="dialog" title="本次作业分组名单" append-to-body width="min(760px,94vw)"
    ><header v-if="snapshots.length" class="snapshot-head">
      <strong>已保存名单</strong>
      <el-tag
        :type="assignment.groups_locked ? 'success' : 'info'"
        :class="{ 'status-neutral': !assignment.groups_locked }"
      >
        {{ assignment.groups_locked ? '名单已锁定' : '草稿名单' }}
      </el-tag>
      <strong
        >{{ snapshots.length }} 组 ·
        {{ snapshots.reduce((n, group) => n + group.members.length, 0) }} 人</strong
      >
      <span v-if="assignment.groups_locked" class="hint"
        >锁定 {{ snapshots[0].locked_at || '未记录' }}</span
      >
    </header>
    <article v-for="group in snapshots" :key="group.id" class="snapshot-group">
      <div class="snapshot-row">
        <div class="snapshot-roster-head snapshot-group-title">
          <strong>{{ group.name }}</strong>
          <span class="hint">{{ group.members.length }} 人</span>
        </div>
        <span v-if="assignment.group_submit_policy === 'any'">任一有效组员可提交</span>
        <template v-else>
          <span
            v-if="
              group.members.some((member) => member.eligible && member.id === group.submitter_id)
            "
          >
            指定提交人 · {{ memberName(group, group.submitter_id) }}
          </span>
          <el-tag v-else type="warning">{{
            group.members.some((member) => member.eligible) ? '待更换提交人' : '无有效提交人'
          }}</el-tag>
          <el-button
            v-if="!readonly && group.members.some((member) => member.eligible)"
            text
            @click="startSubmitterEdit(group)"
            >更换</el-button
          >
        </template>
      </div>
      <div v-if="editing === group.id && !readonly" class="snapshot-row">
        <el-select v-model="nextSubmitter" placeholder="选择提交人" aria-label="选择提交人">
          <el-option
            v-for="member in group.members.filter((item) => item.eligible)"
            :key="member.id"
            :label="member.name"
            :value="member.id"
          />
        </el-select>
        <el-button :disabled="!nextSubmitter || saving" @click="updateSubmitter(group)"
          >保存</el-button
        >
        <el-button :disabled="saving" text @click="editing = null">取消</el-button>
      </div>
      <GroupMemberList :members="group.members" :leader-id="group.snapshot_leader_id">
        <template #status="{ member }">
          <small v-if="!member.eligible" class="snapshot-ineligible">已离课或停用</small>
        </template>
      </GroupMemberList>
    </article>
    <details v-if="assignment.groups_locked && publishedUnassigned?.length" class="snapshot-note">
      <summary>
        发布记录 · 发布时未安排
        {{ publishedUnassigned.length }} 人
      </summary>
      <GroupMemberList :members="publishedUnassigned" />
    </details>
    <p v-if="!snapshots.length" class="hint">请在作业编辑页查看分组名单。</p>
  </el-dialog>
</template>

<style scoped>
.snapshot-head,
.snapshot-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-start;
}
.snapshot-head {
  margin: 14px 0;
  align-items: center;
}
.snapshot-group {
  margin: 10px 0;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  padding: 12px;
}
.snapshot-group-title {
  flex: 1 1 150px;
  margin-bottom: 0;
}
.snapshot-group > .group-member-list {
  margin-top: 12px;
}

.snapshot-row .el-select {
  width: min(230px, 100%);
}
.snapshot-note {
  margin: 10px 0;
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface-subtle);
}
.snapshot-note p {
  margin: 8px 0 0;
}

.snapshot-roster-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  align-items: baseline;
  margin-bottom: 8px;
}
details > .group-member-list {
  margin-top: 8px;
}
.snapshot-ineligible {
  color: var(--color-warning-fg);
}
summary {
  cursor: pointer;
}
</style>
