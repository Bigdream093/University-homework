<script setup>
import { ref, watch } from 'vue'
import PreviewGallery from './PreviewGallery.vue'
const props = defineProps({
  compare: Boolean,
  modelValue: Boolean,
  previews: { type: Array, default: () => [] },
  title: { type: String, default: '作业预览图' },
  initialIndex: { type: Number, default: 0 },
})
defineEmits(['update:modelValue'])
const comparing = ref(false)
watch(
  () => props.modelValue,
  () => {
    comparing.value = false
  },
)
</script>
<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    width="min(1500px,96vw)"
    top="3vh"
    append-to-body
    destroy-on-close
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-switch v-if="compare && previews.length > 1" v-model="comparing" active-text="并排对比" />
    <div v-if="modelValue" :class="{ comparison: comparing }">
      <PreviewGallery
        :previews="previews"
        :initial-index="initialIndex"
        :keyboard-active="!comparing"
      />
      <PreviewGallery
        v-if="comparing"
        :previews="previews"
        :initial-index="(initialIndex + 1) % previews.length"
        :keyboard-active="false"
      />
    </div>
  </el-dialog>
</template>
<style scoped>
.comparison {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.comparison :deep(.preview-gallery-toolbar) {
  flex-wrap: wrap;
}
</style>
