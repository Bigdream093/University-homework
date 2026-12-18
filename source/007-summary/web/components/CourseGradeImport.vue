<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import { useGradeImport } from '../behaviors/useGradeImport.js'

const props = defineProps({
  modelValue: Boolean,
  courseId: { type: [String, Number], required: true },
  courseName: { type: String, default: '' },
  readonly: Boolean,
})
const emit = defineEmits(['update:modelValue', 'imported'])
const { downloadTemplate, downloadingTemplate, endpoint } = useGradeImport(props)
const file = ref(null)
const result = ref(null)
const error = ref('')
const phase = ref('')
const busy = computed(() => Boolean(phase.value))
const changes = computed(() => result.value?.changes ?? [])
const errors = computed(() => result.value?.errors ?? [])
const canApply = computed(
  () =>
    !props.readonly &&
    !busy.value &&
    Boolean(
      result.value?.previewToken && file.value && changes.value.length && !errors.value.length,
    ),
)
let generation = 0
watch(
  () => [props.modelValue, props.courseId, props.readonly],
  () => {
    generation++
    file.value = null
    result.value = null
    error.value = ''
    phase.value = ''
  },
  { flush: 'sync' },
)

function changeVisibility(visible) {
  if (!busy.value) emit('update:modelValue', visible)
}
function formFor(currentFile, token) {
  const body = new FormData()
  body.append('file', currentFile)
  if (token) body.append('previewToken', token)
  return body
}

async function previewFile(options) {
  if (busy.value || props.readonly || !props.modelValue) {
    options.onError(new Error('当前无法预检成绩表'))
    return
  }
  result.value = null
  file.value = null
  error.value = ''
  if (!/\.xlsx$/i.test(options.file.name) || options.file.size > 5 * 1024 * 1024) {
    error.value = '请选择不超过 5 MB 的 .xlsx 文件'
    options.onError(new Error(error.value))
    return
  }
  const current = ++generation
  phase.value = 'preview'
  try {
    const { data } = await api.post(
      `${endpoint(props.courseId)}/import-preview`,
      formFor(options.file),
    )
    if (generation !== current) return
    file.value = options.file
    result.value = data
    options.onSuccess(data)
  } catch (cause) {
    if (generation !== current) return
    error.value = messageOf(cause)
    options.onError(cause)
  } finally {
    if (generation === current) phase.value = ''
  }
}

function queuePreview(options) {
  // Own completion callbacks instead of returning a Promise that el-upload also observes.
  void previewFile(options)
}

async function applyImport() {
  if (!canApply.value) return
  const current = ++generation
  phase.value = 'apply'
  error.value = ''
  try {
    const { data } = await api.post(
      `${endpoint(props.courseId)}/import`,
      formFor(file.value, result.value.previewToken),
    )
    if (generation !== current) return
    ElMessage.success(`已导入 ${data.updated} 条作业评分`)
    emit('imported')
    emit('update:modelValue', false)
  } catch (cause) {
    if (generation !== current) return
    error.value = messageOf(cause)
    if ([400, 409].includes(cause?.response?.status)) result.value = null
  } finally {
    if (generation === current) phase.value = ''
  }
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="导入成绩表"
    width="min(760px, 94vw)"
    append-to-body
    :show-close="!busy"
    :close-on-click-modal="!busy"
    :close-on-press-escape="!busy"
    @update:model-value="changeVisibility"
  >
    <p class="hint">
      请用本课程模板填写作业原始分。空白不修改，0 表示零分。选文件后先核对，不会立即写入。
    </p>
    <div class="import-actions">
      <el-button
        :loading="downloadingTemplate"
        :disabled="readonly || busy"
        @click="downloadTemplate"
      >
        下载导入模板
      </el-button>
      <el-upload
        :show-file-list="false"
        accept=".xlsx"
        :disabled="readonly || busy"
        :http-request="queuePreview"
      >
        <el-button plain type="primary" :loading="phase === 'preview'" :disabled="readonly || busy">
          选择 .xlsx 文件
        </el-button>
      </el-upload>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    <template v-if="result">
      <p role="status">
        {{ file?.name }} · {{ changes.length }} 条评分有变更，{{ errors.length }} 条问题
      </p>
      <el-alert
        v-if="errors.length"
        title="修正以下问题后，请重新选择文件。本次尚未写入成绩。"
        type="warning"
        :closable="false"
      >
        <div class="import-errors">
          <div v-for="(item, index) in errors" :key="index">
            <span v-if="item.row">第 {{ item.row }} 行 · </span>{{ item.reason }}
          </div>
        </div>
      </el-alert>
      <el-table v-else-if="changes.length" :data="changes" size="small" max-height="350">
        <el-table-column prop="row" label="行" width="54" />
        <el-table-column prop="username" label="学号" min-width="115" show-overflow-tooltip />
        <el-table-column prop="assignment" label="作业" min-width="130" show-overflow-tooltip />
        <el-table-column label="原分" width="72">
          <template #default="{ row }">{{ row.previousScore ?? '—' }}</template>
        </el-table-column>
        <el-table-column prop="score" label="导入分" width="80" />
      </el-table>
      <p v-else>没有需要更新的评分。</p>
    </template>
    <template #footer>
      <el-button :disabled="busy" @click="changeVisibility(false)">取消</el-button>
      <el-button
        type="primary"
        :disabled="!canApply"
        :loading="phase === 'apply'"
        @click="applyImport"
      >
        确认导入
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.import-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.import-errors {
  max-height: 160px;
  overflow: auto;
}
</style>
