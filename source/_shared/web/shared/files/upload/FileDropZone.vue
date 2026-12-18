<script setup>
import { onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { formatFileSize } from '../utils/files.js'

const props = defineProps({
  modelValue: { type: [File, null], default: null },
  disabled: Boolean,
  material: Boolean,
  original: Object,
  maxBytes: Number,
  placeholder: { type: String, default: '选择文件' },
  accept: { type: String, default: null },
  id: { type: String, default: () => `dropzone-${Math.random().toString(36).slice(2, 10)}` },
})
const emit = defineEmits(['update:modelValue'])

const problem = ref('')
function removeFile() {
  if (props.disabled) return
  problem.value = ''
  emit('update:modelValue', null)
}
const dragging = ref(false)
let dragDepth = 0
const input = ref(null)

function emitFile(selected) {
  if (props.disabled) return
  if (!selected) return
  if (selected instanceof FileList) {
    if (selected.length > 1) ElMessage.warning('一次只能选择一个文件，已选用第一个')
    selected = selected[0]
  }
  if (!selected) return
  problem.value = ''
  if (
    props.accept &&
    !props.accept
      .split(',')
      .some(
        (ext) =>
          selected.name.toLowerCase().endsWith(ext.trim().toLowerCase()) &&
          selected.name.length > ext.trim().length,
      )
  )
    problem.value = '请选择以下格式的文件：' + props.accept
  else if (props.maxBytes && selected.size > props.maxBytes)
    problem.value =
      (props.material ? '课程资料' : '当前文件 ' + formatFileSize(selected.size) + '，作业源文件') +
      '单文件不能超过 ' +
      formatFileSize(props.maxBytes).replace('.0 ', ' ')
  if (problem.value) {
    if (props.modelValue) problem.value += '。已保留之前选择的文件。'
    else if (props.original) problem.value += '。原附件保持不变。'
    return
  }
  emit('update:modelValue', selected)
}

function onChange(event) {
  emitFile(event.target.files)
  event.target.value = ''
}

function onDragEnter() {
  if (props.disabled) return
  dragDepth += 1
  dragging.value = true
}
function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) dragging.value = false
}
function onDrop(event) {
  dragDepth = 0
  dragging.value = false
  emitFile(event.dataTransfer?.files)
}

function activateWithKeyboard(event) {
  if (props.disabled || !['Enter', ' '].includes(event.key)) return
  event.preventDefault()
  input.value?.click()
}

// 拖到上传框以外的区域时阻止浏览器默认打开文件。
function preventWindowDrop(event) {
  event.preventDefault()
}
window.addEventListener('dragover', preventWindowDrop)
window.addEventListener('drop', preventWindowDrop)
onUnmounted(() => {
  window.removeEventListener('dragover', preventWindowDrop)
  window.removeEventListener('drop', preventWindowDrop)
})

// 父组件把值置回空时清空 input，保证同一文件可以重复选择。
watch(
  () => props.modelValue,
  (value) => {
    if (!value && input.value) input.value.value = ''
  },
)
</script>

<template>
  <input
    :id="id"
    ref="input"
    type="file"
    hidden
    :accept="accept"
    :disabled="disabled"
    @change="onChange"
  />
  <div
    v-if="modelValue || original"
    class="file-choice"
    :class="{ current: !modelValue, disabled, dragging }"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <div class="choice-content" role="status">
      <strong class="choice-status">{{
        !modelValue
          ? '当前资料文件'
          : original
            ? '✓ 已选择替换文件'
            : material
              ? '✓ 已选择资料文件'
              : '✓ 已选择作业源文件'
      }}</strong>
      <div class="choice-filename">{{ modelValue?.name ?? original.file_name }}</div>
      <span class="choice-detail"
        >{{ formatFileSize(modelValue?.size ?? original.file_size)
        }}<template v-if="original">
          ·
          {{
            modelValue
              ? '保存后将替换「' + original.file_name + '」'
              : '只改标题或说明时，无需重新选文件。'
          }}</template
        ></span
      >
    </div>
    <div class="choice-actions">
      <el-button size="small" :disabled="disabled" @click="input?.click()">{{
        original && !modelValue ? '替换文件' : '更换文件'
      }}</el-button>
      <el-button v-if="modelValue" size="small" :disabled="disabled" @click="removeFile">{{
        original ? '取消替换' : '移除文件'
      }}</el-button>
    </div>
  </div>
  <label
    v-else
    :for="id"
    class="upload-dropzone file-dropzone"
    :class="{ dragging, disabled, invalid: problem }"
    role="button"
    tabindex="0"
    :aria-disabled="disabled"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
    @keydown="activateWithKeyboard"
  >
    <span class="upload-dropzone__icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v5h14v-5" />
      </svg>
    </span>
    <span class="upload-dropzone__main">
      <strong class="upload-dropzone__title">{{
        dragging ? '松开即可选用该文件' : placeholder
      }}</strong>
      <span class="upload-dropzone__selected">点击选择或拖拽文件到这里</span>
    </span>
    <span v-if="$slots.default" class="upload-dropzone__details"><slot /></span>
  </label>
  <p v-if="problem" role="alert" class="choice-error">{{ problem }}</p>
</template>
