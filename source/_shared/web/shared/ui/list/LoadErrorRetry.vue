<script setup>
defineProps({
  message: { type: String, required: true },
  retryLabel: { type: String, default: '重试' },
})
const emit = defineEmits(['retry'])
</script>

<template>
  <el-alert :title="message" type="error" show-icon :closable="false" style="margin-bottom: 14px">
    <el-button size="small" @click="emit('retry')">{{ retryLabel }}</el-button>
  </el-alert>
</template>
