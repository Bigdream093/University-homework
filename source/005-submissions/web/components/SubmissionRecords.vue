<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import RequiredAnswerContent from '../../../_shared/web/shared/ui/content/RequiredAnswerContent.vue'
const props = defineProps({ apiBase: String })
const emit = defineEmits(['download'])
const visible = ref(false),
  history = ref([]),
  expanded = ref(null)
const states = { replaced: '已替换', legacy_unknown: '旧记录状态未知', missing: '文件缺失' }
async function open() {
  expanded.value = null
  try {
    history.value = props.apiBase ? (await api.get(props.apiBase + '/history')).data : []
    visible.value = true
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
function download(row) {
  const group = props.apiBase.startsWith('/group-submissions/')
  const id = Number(props.apiBase.split('/').pop())
  emit('download', {
    endpoint: '/api' + props.apiBase + '/file?history_id=' + row.id,
    ticket: { kind: 'submission-file', id, group, historyId: row.id },
    fileName: row.display_file_name || row.file_name || '在线作答.txt',
  })
}
defineExpose({ open })
</script>
<template>
  <el-button @click="open">提交历史</el-button>
  <el-dialog
    v-model="visible"
    title="提交历史"
    class="student-records-dialog"
    width="min(760px,94vw)"
  >
    <p v-if="!history.length" class="empty">暂无提交历史。</p>
    <template v-else>
      <p class="total">共提交 {{ history.length }} 次</p>
      <div class="versions">
        <article v-for="(row, index) in history" :key="row.id">
          <div class="summary">
            <div class="version">
              <strong>第 {{ row.submit_count ?? history.length - index }} 次</strong>
              <el-tag v-if="row.was_returned" size="small" type="warning">教师退回</el-tag>
              <el-tag v-else-if="index === 0" size="small" type="success">当前有效</el-tag>
              <el-tag v-else-if="['available', 'online'].includes(row.file_state)" size="small"
                >追加保留</el-tag
              >
            </div>
            <time>{{ row.submitted_at }}</time>
            <span :class="{ late: row.is_late }">{{ row.is_late ? '迟交' : '准时' }}</span>
            <span class="filename" :title="row.display_file_name || row.file_name">{{
              row.display_file_name || row.file_name || '在线作答'
            }}</span>
            <div class="actions">
              <el-button
                v-if="['available', 'online'].includes(row.file_state)"
                link
                type="primary"
                @click="download(row)"
                >下载</el-button
              >
              <span v-else>{{ states[row.file_state] || '不可下载' }}</span>
              <el-button
                link
                type="primary"
                :aria-expanded="expanded === row.id"
                @click="expanded = expanded === row.id ? null : row.id"
                >{{ expanded === row.id ? '收起' : '展开' }}</el-button
              >
            </div>
          </div>
          <div v-if="expanded === row.id" class="details">
            <div v-if="row.file_name">源文件&emsp;{{ row.display_file_name || row.file_name }}</div>
            <div v-if="row.preview_count">预览图&emsp;{{ row.preview_count }} 张</div>
            <div v-if="row.submitted_by_name">
              提交人&emsp;{{ row.submitted_by_name
              }}<template v-if="row.group_name"> · {{ row.group_name }}</template>
            </div>
            <div v-if="row.effective_deadline !== undefined">
              提交时截止时间&emsp;{{ row.effective_deadline || '不限' }}
            </div>
            <RequiredAnswerContent
              v-if="row.content || row.required_questions?.length"
              :questions="row.required_questions"
              :values="row.answer_values"
              :content="row.content"
            />
            <div v-if="row.receipt_no" class="number">回执编号&emsp;{{ row.receipt_no }}</div>
            <div v-else>此记录暂无回执编号</div>
          </div>
        </article>
      </div>
    </template>
    <template #footer><el-button @click="visible = false">关闭</el-button></template>
  </el-dialog>
</template>
<style scoped>
.total {
  margin: 0 0 10px;
  color: var(--el-text-color-secondary);
}
.versions {
  max-height: 55vh;
  overflow: auto;
}
article {
  border-top: 1px solid var(--el-border-color-light);
}
.summary {
  display: grid;
  grid-template-columns: 140px 156px 36px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 16px 0;
}
.version,
.actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.actions .el-button {
  margin: 0;
}
.actions span,
.number {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.filename {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.late {
  color: var(--el-color-warning-dark-2);
}
.details {
  padding: 12px 16px;
  line-height: 1.9;
  overflow-wrap: anywhere;
  background: var(--el-fill-color-light);
  margin-bottom: 12px;
  border-radius: 6px;
}
@media (max-width: 760px) {
  .summary {
    grid-template-columns: 1fr auto;
    gap: 8px;
  }
  time {
    grid-row: 2;
    grid-column: 1;
  }
  .actions {
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
  }
  .filename {
    grid-column: 1/-1;
  }
  .summary > span:not(.filename) {
    justify-self: end;
  }
}
</style>
