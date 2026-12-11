<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../base/api/apiRequest.js'
import GroupMemberList from './GroupMemberList.vue'
const props = defineProps({
  assignment: Object,
  readonly: Boolean,
  hideTrigger: Boolean,
  triggerLabel: { type: String, default: '作业分组设置' },
})
const courseFormation = ref(null)
const editing = ref(null)
const nextSubmitter = ref(null)
const saving = ref(false)
const publishedUnassigned = computed(() => snapshots.value[0]?.published_unassigned)
const formatMembers = (members) =>
  members.map((member) => member.name + '（' + member.username + '）').join('、')
const changedGroups = computed(() =>
  snapshots.value.filter((snapshot) => {
    const source = groups.value.find((group) => group.id === snapshot.source_group_id)
    return (
      !source ||
      source.name !== snapshot.name ||
      source.leader_id !== snapshot.snapshot_leader_id ||
      source.members.length !== snapshot.members.length ||
      source.members.some((member) => !snapshot.members.some((saved) => saved.id === member.id))
    )
  }),
)
const addedGroups = computed(() =>
  snapshots.value.length
    ? groups.value.filter(
        (group) => !snapshots.value.some((snapshot) => snapshot.source_group_id === group.id),
      )
    : [],
)
const dialog = ref(false),
  groups = ref([]),
  snapshots = ref([])
const managingGroups = ref(false)
const canSnapshot = computed(
  () =>
    courseFormation.value?.state === 'locked' &&
    !courseFormation.value.grouping_issue &&
    groups.value.length > 0,
)
const canSelect = computed(
  () => props.assignment.status === 'draft' && !props.assignment.groups_locked && !props.readonly,
)
async function loadSnapshotData() {
  try {
    const snapshotsResponse = await api.get('/assignments/' + props.assignment.id + '/groups')
    snapshots.value = snapshotsResponse.data
    if (canSelect.value) {
      const courseId = props.assignment.course_id
      const [courseGroups, formation] = await Promise.all([
        api.get('/courses/' + courseId + '/groups'),
        api.get('/courses/' + courseId + '/group-formation'),
      ])
      groups.value = courseGroups.data
      courseFormation.value = formation.data
    }
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
async function openSnapshot() {
  editing.value = null
  managingGroups.value = false
  groups.value = []
  courseFormation.value = null
  await loadSnapshotData()
  dialog.value = true
}
defineExpose({ openSnapshot })

async function returnToSnapshot() {
  await loadSnapshotData()
  editing.value = null
  managingGroups.value = false
}
async function generateSnapshot() {
  if (saving.value || !canSnapshot.value) return
  saving.value = true
  try {
    await api.post('/assignments/' + props.assignment.id + '/groups/snapshot', {})
    await loadSnapshotData()
    ElMessage.success('已保存全班成员快照')
  } catch (error) {
    ElMessage.error(messageOf(error))
    await loadSnapshotData()
  } finally {
    saving.value = false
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
  <el-button v-if="!hideTrigger" @click.stop="openSnapshot">{{ triggerLabel }}</el-button
  ><el-dialog v-model="dialog" title="本次作业固定分组" width="min(700px,94vw)"
    ><template v-if="managingGroups && canSelect">
      <el-button @click="returnToSnapshot">返回作业快照</el-button>
      <slot name="course-groups" />
    </template>
    <template v-else>
      <section v-if="canSelect" class="snapshot-selection" aria-label="全班成员快照">
        <div class="snapshot-roster-head">
          <strong>全班成员快照</strong>
        </div>
        <p v-if="!canSnapshot" class="hint">
          {{
            courseFormation?.grouping_issue ||
            '请先在课程分组中完成并锁定名单。锁定后将采用全班小组。'
          }}
        </p>
        <el-button v-if="canSnapshot" type="primary" :loading="saving" @click="generateSnapshot">{{
          snapshots.length ? '重新生成全班快照' : '生成全班快照'
        }}</el-button>
        <el-button v-if="$slots['course-groups']" @click="managingGroups = true"
          >管理课程小组</el-button
        >
      </section>
      <details v-if="canSelect && canSnapshot && !snapshots.length" open class="snapshot-note">
        <summary>全班分组预览</summary>
        <section v-for="group in groups" :key="group.id" class="snapshot-roster">
          <div class="snapshot-roster-head">
            <strong>{{ group.name }}</strong>
            <span class="hint"
              >{{ group.members.length }} 人 · 默认提交人
              {{ memberName(group, group.leader_id) }}</span
            >
          </div>
          <GroupMemberList :members="group.members" :leader-id="group.leader_id" />
        </section>
      </details>
      <header v-if="snapshots.length" class="snapshot-head">
        <strong>已保存名单</strong>
        <el-tag
          :type="assignment.groups_locked ? 'success' : 'info'"
          :class="{ 'status-neutral': !assignment.groups_locked }"
        >
          {{ assignment.groups_locked ? '名单已锁定' : '草稿快照' }}
        </el-tag>
        <strong
          >{{ snapshots.length }} 组 ·
          {{ snapshots.reduce((n, group) => n + group.members.length, 0) }} 人</strong
        >
        <span v-if="assignment.groups_locked" class="hint"
          >锁定 {{ snapshots[0].locked_at || '未记录' }}</span
        >
      </header>
      <p
        v-if="
          canSelect &&
          snapshots.some((group) => group.members.some((member) => member.eligible === 0))
        "
        role="alert"
      >
        草稿中有成员已离课或停用，请重新锁定课程分组并生成全班快照。
      </p>
      <details
        v-if="canSelect && (changedGroups.length || addedGroups.length)"
        class="snapshot-note"
      >
        <summary>
          课程分组自取样后有变动（{{ changedGroups.length + addedGroups.length }} 组）
        </summary>
        <p v-for="group in changedGroups" :key="group.id">
          {{ group.name }} · 固定名单 {{ formatMembers(group.members) }} <br />当前名单
          {{
            formatMembers(
              groups.find((item) => item.id === group.source_group_id)?.members || [],
            ) || '来源小组已不存在'
          }}
        </p>
        <p v-for="group in addedGroups" :key="group.id">{{ group.name }} · 新增小组</p>
      </details>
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
      <p v-if="!snapshots.length" class="hint">
        尚未生成成员快照。请在锁定课程分组后生成，再发布作业。
      </p>
    </template></el-dialog
  >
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
.snapshot-selection {
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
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
.snapshot-roster {
  margin-top: 12px;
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
