<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { readSession } from '../../base/session/userSession.js'
import api, { messageOf } from '../../base/api/apiRequest.js'
import { useRefresh } from '../../ui/list/useRefresh.js'
const props = defineProps({ assignmentId: [String, Number], canApply: Boolean, readonly: Boolean })
const emit = defineEmits(['changed'])
const user = computed(() => readSession()?.user ?? null)
const teacher = computed(() => user.value?.role === 'teacher')
const rows = ref([]),
  dialog = ref(false),
  decision = ref(null),
  reason = ref(''),
  date = ref(''),
  status = ref('approved'),
  busy = ref(false)
const labels = {
  pending: '待审批',
  approved: '已批准',
  rejected: '已拒绝',
  withdrawn: '已撤回',
  cancelled: '已取消',
}
async function load() {
  if (!props.assignmentId) return
  try {
    rows.value = (await api.get('/assignments/' + props.assignmentId + '/extensions')).data
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
function open(row = null) {
  decision.value = row
  reason.value = ''
  date.value = row?.requested_deadline || ''
  status.value = 'approved'
  dialog.value = true
}
async function save() {
  busy.value = true
  try {
    if (decision.value)
      await api.post('/extensions/' + decision.value.id + '/decision', {
        status: status.value,
        approved_deadline: date.value,
        decision_reason: reason.value,
      })
    else
      await api.post('/assignments/' + props.assignmentId + '/extensions', {
        reason: reason.value,
        requested_deadline: date.value,
      })
    dialog.value = false
    await load()
    emit('changed')
    ElMessage.success('已保存')
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    busy.value = false
  }
}
async function withdraw(extension) {
  try {
    await api.post('/extensions/' + extension.id + '/withdraw')
    await load()
    emit('changed')
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
useRefresh(load)
</script>
<template>
  <section class="panel extension-panel">
    <div class="toolbar extension-toolbar">
      <h3>延期申请</h3>
      <div class="extension-actions">
        <el-button @click="load">刷新</el-button>
        <el-button
          v-if="!teacher && canApply && !readonly"
          :disabled="rows.some((extension) => extension.status === 'pending')"
          @click="open()"
          >申请延期</el-button
        >
        <router-link
          class="el-button"
          :to="{ path: '/help', hash: teacher ? '#teacher-extension' : '#student-extension' }"
          ><span>延期规则</span></router-link
        >
      </div>
    </div>
    <p v-if="teacher" class="hint">
      申请不等于批准；不增加提交次数，不改变过去的迟交记录。小组理由仅申请人和教师可见。
    </p>
    <article v-for="extension in rows" :key="extension.id" class="assignment-card">
      <b
        >{{ labels[extension.status] }} {{ extension.group_name || extension.requester_name || '' }}
        {{ extension.requester_username || '' }}</b
      >
      <p>
        希望延至：{{ extension.requested_deadline }}
        <template v-if="extension.approved_deadline">
          · 批准至：{{ extension.approved_deadline }}</template
        >
      </p>
      <p v-if="extension.reason">理由：{{ extension.reason }}</p>
      <p v-if="extension.decision_reason">审批说明：{{ extension.decision_reason }}</p>
      <el-button
        v-if="teacher && extension.status === 'pending' && !readonly"
        @click="open(extension)"
        >审批</el-button
      ><el-button
        v-if="
          !teacher &&
          extension.requester_id === user?.id &&
          extension.status === 'pending' &&
          !readonly
        "
        @click="withdraw(extension)"
        >撤回申请</el-button
      >
    </article>
    <p v-if="!rows.length" class="hint">暂无延期申请。</p>
    <el-dialog v-model="dialog" :title="decision ? '审批延期' : '申请延期'" width="min(540px,94vw)"
      ><el-form label-position="top"
        ><el-form-item v-if="decision" label="决定"
          ><el-radio-group v-model="status"
            ><el-radio value="approved">批准</el-radio
            ><el-radio value="rejected">拒绝</el-radio></el-radio-group
          ></el-form-item
        ><el-form-item v-if="!decision || status === 'approved'" label="延至（北京时间）"
          ><el-date-picker
            v-model="date"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss" /></el-form-item
        ><el-form-item :label="decision ? '审批说明（拒绝必填）' : '申请理由（必填）'"
          ><el-input
            v-model="reason"
            type="textarea"
            :rows="4"
            maxlength="2000" /></el-form-item></el-form
      ><template #footer
        ><el-button @click="dialog = false">取消</el-button
        ><el-button type="primary" :loading="busy" @click="save">确认</el-button></template
      ></el-dialog
    >
  </section>
</template>

<style scoped>
.extension-panel {
  margin-top: 20px;
}
.extension-toolbar {
  gap: 16px;
  margin-bottom: 14px;
}
.extension-toolbar h3 {
  margin: 0;
}
.extension-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.extension-actions .el-button {
  margin: 0;
  text-decoration: none;
}
.extension-panel > .hint {
  margin: 12px 0 0;
  line-height: 1.7;
}
</style>
