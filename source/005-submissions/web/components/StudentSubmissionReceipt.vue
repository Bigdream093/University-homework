<script setup>
defineProps({ modelValue: Boolean, receipt: Object })
defineEmits(['update:modelValue', 'show-history', 'return-to-course'])
</script>
<template>
  <el-dialog
    :model-value="modelValue"
    title="提交成功"
    class="student-receipt-dialog"
    width="min(420px,92vw)"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <template v-if="receipt">
      <p v-if="receipt.receipt_no">
        提交回执：<strong>{{ receipt.receipt_no }}</strong>
      </p>
      <div class="result-time">
        {{ receipt.submitted_at }}
        <el-tag :type="receipt.is_late ? 'warning' : 'success'" size="small">{{
          receipt.is_late ? '迟交' : '准时提交'
        }}</el-tag>
      </div>
      <p>
        {{ receipt.display_file_name || receipt.file_name || '在线作答'
        }}<span v-if="receipt.preview_count"> · 预览图 {{ receipt.preview_count }} 张</span>
      </p>
    </template>
    <template #footer>
      <el-button @click="$emit('show-history')">查看提交历史</el-button>
      <el-button type="primary" @click="$emit('return-to-course')">返回课程</el-button>
    </template>
  </el-dialog>
</template>
<style scoped>
.result-time {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
p {
  overflow-wrap: anywhere;
  line-height: 1.6;
  margin: 12px 0 0;
}
p span {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
</style>
