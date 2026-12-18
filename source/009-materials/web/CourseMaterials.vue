<script setup>
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useChunkUpload } from '../../_shared/web/shared/files/upload/useChunkUpload.js'
import LoadErrorRetry from '../../_shared/web/shared/ui/list/LoadErrorRetry.vue'
import { useAsyncList } from '../../_shared/web/shared/ui/list/useAsyncList.js'
import { useRefresh } from '../../_shared/web/shared/ui/list/useRefresh.js'
import api, { clientPolicy, messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { formatFileSize } from '../../_shared/web/shared/files/utils/files.js'
import { isDialogDismissal } from '../../_shared/web/shared/ui/interaction/dialog.js'
import FileDropZone from '../../_shared/web/shared/files/upload/FileDropZone.vue'
import DownloadTaskPanel from '../../_shared/web/shared/files/download/DownloadTaskPanel.vue'
import DownloadHistory from '../../_shared/web/shared/files/download/DownloadHistory.vue'
import { useDownload } from '../../_shared/web/shared/files/download/useDownload.js'
import { materialFileDownload } from './downloads.js'

const props = defineProps({
  courseId: { type: [String, Number], required: true },
  mode: {
    type: String,
    default: 'teacher',
    validator: (mode) => ['teacher', 'student'].includes(mode),
  },
  readonly: Boolean,
  active: Boolean,
})
const {
  data: materials,
  loading,
  loaded,
  loadError,
  load,
} = useAsyncList(
  async (signal) => (await api.get(`/courses/${props.courseId}/materials`, { signal })).data,
)

const compactStudentView = ref(false)
if (props.mode === 'student') {
  let viewport
  function syncViewport() {
    compactStudentView.value = Boolean(viewport?.matches)
  }
  onMounted(() => {
    viewport = window.matchMedia?.('(max-width: 640px)')
    syncViewport()
    viewport?.addEventListener('change', syncViewport)
  })
  onScopeDispose(() => viewport?.removeEventListener('change', syncViewport))
}

const ordering = ref(false)
async function moveMaterial(material, direction) {
  if (ordering.value || props.readonly) return
  ordering.value = true
  try {
    await api.post(`/materials/${material.id}/move`, { direction })
    await load()
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    ordering.value = false
  }
}
const dialog = ref(false)
const editId = ref(null)
const originalFile = ref(null)
const form = ref({ title: '', description: '', file: null })
const materialMaxBytes = computed(() => clientPolicy.materialUploadMaxBytes || 0)
const materialLimitLabel = computed(() => {
  const bytes = materialMaxBytes.value
  if (!bytes) return ''
  return bytes % 1024 ** 3 === 0 ? `${bytes / 1024 ** 3} GB` : `${bytes / 1024 ** 2} MB`
})
const uploading = ref(false)
const upload = useChunkUpload(),
  {
    percent,
    state,
    busy,
    loaded: uploadedBytes,
    total,
    canPause,
    canCancel,
    canRestart,
    phase,
  } = upload
const readers = ref([]),
  readersDialog = ref(false)
const startingIds = ref(new Set())
const downloadTask = useDownload()
async function showReaders(material) {
  try {
    readers.value = (await api.get('/materials/' + material.id + '/downloads')).data
    readersDialog.value = true
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}

function openMaterialDialog(material) {
  upload.resetDisplay?.()
  editId.value = material?.id || null
  originalFile.value = material || null
  form.value = {
    title: material?.title || '',
    description: material?.description || '',
    file: null,
  }
  dialog.value = true
}

function chooseMaterial(file) {
  if (form.value.file !== file) upload.resetDisplay?.()
  form.value.file = file
}
async function restartUpload() {
  try {
    await ElMessageBox.confirm('将从头上传文件，已选文件、标题和说明会保留。', '重新上传', {
      confirmButtonText: '重新上传',
      cancelButtonText: '保留进度',
      type: 'warning',
    })
  } catch {
    return
  }
  if (canRestart.value) await save(true)
}
async function save(restart = false) {
  if (!form.value.title.trim()) {
    ElMessage.warning('请填写资料标题')
    return
  }
  if (!editId.value && !form.value.file) {
    ElMessage.warning('请选择要上传的资料文件')
    return
  }
  if (materialMaxBytes.value && form.value.file?.size > materialMaxBytes.value) {
    ElMessage.warning(`课程资料单文件不能超过 ${materialLimitLabel.value}`)
    return
  }
  uploading.value = true
  try {
    const metadata = { title: form.value.title, description: form.value.description }
    await upload.start({
      restart: restart === true,
      kind: 'material',
      target: editId.value
        ? { mode: 'update', material_id: editId.value }
        : { mode: 'create', course_id: Number(props.courseId) },
      metadata,
      files: [{ role: 'file', file: form.value.file, order: 0 }],
      fallback: {
        url: editId.value ? `/materials/${editId.value}` : `/courses/${props.courseId}/materials`,
        method: editId.value ? 'put' : 'post',
        statusUrl: editId.value
          ? `/materials/${editId.value}/upload-status/`
          : `/courses/${props.courseId}/material-upload-status/`,
        fields: metadata,
        file: form.value.file,
      },
    })
    dialog.value = false
    ElMessage.success(editId.value ? '资料已更新' : '资料已上传')
    load()
  } catch (error) {
    if (!['UPLOAD_PAUSED', 'UPLOAD_CANCELLED', 'UPLOAD_RECOVERY_PAUSED'].includes(error.code))
      ElMessage.error(messageOf(error))
  } finally {
    uploading.value = false
  }
}

async function downloadMaterial(material) {
  if (startingIds.value.has(material.id)) return
  startingIds.value.add(material.id)
  try {
    await downloadTask.start(materialFileDownload(material))
  } finally {
    startingIds.value.delete(material.id)
  }
}

async function removeMaterial(material) {
  try {
    await ElMessageBox.confirm(
      `确定删除资料「${material.title}」？删除后文件将一并移除。`,
      '确认',
      {
        type: 'warning',
      },
    )
    await api.delete(`/materials/${material.id}`)
    ElMessage.success('资料已删除')
    load()
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  }
}

useRefresh(
  load,
  props.mode === 'student' ? { active: () => props.active, minInterval: 15000 } : undefined,
)
</script>

<template>
  <div>
    <div class="material-toolbar">
      <div v-if="mode === 'teacher'" class="material-upload-actions">
        <el-button type="primary" :disabled="readonly" @click="openMaterialDialog()"
          >上传资料</el-button
        >
        <span v-if="materialLimitLabel" class="hint">单文件最多 {{ materialLimitLabel }}</span>
      </div>
      <div class="material-view-actions">
        <el-button :loading="loading" @click="load">刷新资料</el-button>
        <DownloadHistory />
      </div>
    </div>
    <LoadErrorRetry v-if="loadError" :message="loadError" @retry="load" />
    <ul
      v-if="materials.length && compactStudentView"
      class="material-cards"
      aria-label="学习资料列表"
    >
      <li v-for="material in materials" :key="material.id" class="material-card">
        <div class="material-card-info">
          <strong>{{ material.title }}</strong>
          <span>{{ material.file_name }} · {{ formatFileSize(material.file_size) }}</span>
        </div>
        <el-button
          size="small"
          type="primary"
          :aria-label="`下载 ${material.title}`"
          :loading="startingIds.has(material.id)"
          :disabled="startingIds.has(material.id)"
          @click="downloadMaterial(material)"
          >下载</el-button
        >
      </li>
    </ul>
    <el-table v-else-if="materials.length" :data="materials" stripe border>
      <el-table-column prop="title" label="标题" min-width="140" show-overflow-tooltip />
      <el-table-column prop="file_name" label="文件" min-width="160" show-overflow-tooltip />
      <el-table-column label="大小" width="100">
        <template #default="{ row }">{{ formatFileSize(row.file_size) }}</template>
      </el-table-column>
      <el-table-column
        prop="download_count"
        :label="mode === 'teacher' ? '学生下载次数' : '下载次数'"
        :width="mode === 'teacher' ? 110 : 80"
      />
      <el-table-column prop="created_at" label="上传时间" width="158" />
      <el-table-column v-if="mode === 'teacher'" label="排序" width="160">
        <template #default="{ row, $index }">
          <el-button
            link
            type="primary"
            :disabled="readonly || ordering || $index === 0"
            @click="moveMaterial(row, 'top')"
            >移到顶部</el-button
          ><el-button
            link
            :disabled="readonly || ordering || $index === 0"
            @click="moveMaterial(row, 'up')"
            >上移</el-button
          ><el-button
            link
            :disabled="readonly || ordering || $index === materials.length - 1"
            @click="moveMaterial(row, 'down')"
            >下移</el-button
          >
        </template>
      </el-table-column>
      <el-table-column label="操作" :width="mode === 'teacher' ? 228 : 80">
        <template #default="{ row }">
          <el-button v-if="mode === 'teacher'" link @click="showReaders(row)"
            >查看下载记录</el-button
          >
          <el-button
            link
            type="primary"
            :loading="startingIds.has(row.id)"
            :disabled="startingIds.has(row.id)"
            @click="downloadMaterial(row)"
            >下载</el-button
          >
          <template v-if="mode === 'teacher'">
            <el-button link :disabled="readonly" @click="openMaterialDialog(row)">编辑</el-button>
            <el-button link type="danger" :disabled="readonly" @click="removeMaterial(row)"
              >删除</el-button
            >
          </template>
        </template>
      </el-table-column>
    </el-table>
    <div v-else-if="loading && !loaded && mode === 'student'" class="empty">正在加载学习资料…</div>
    <div v-else-if="loaded || (mode === 'teacher' && !loadError)" class="empty">
      {{ mode === 'teacher' ? '还没有上传学习资料。' : '老师还没有上传学习资料。' }}
    </div>

    <el-dialog
      v-if="mode === 'teacher'"
      v-model="dialog"
      destroy-on-close
      :title="editId ? '编辑资料' : '上传资料'"
      :show-close="!busy"
      :close-on-click-modal="!busy"
      :close-on-press-escape="!busy"
      width="min(700px, 94vw)"
      append-to-body
    >
      <el-form label-position="top" :disabled="busy || phase === 'uncertain'">
        <el-form-item label="标题">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="说明（可选）">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item :label="editId ? '资料附件' : '资料附件（必选）'">
          <FileDropZone
            :key="editId || 'new'"
            :model-value="form.file"
            @update:model-value="chooseMaterial"
            :disabled="busy || phase === 'uncertain'"
            :original="originalFile"
            :max-bytes="materialMaxBytes"
            placeholder="选择课程资料"
            material
          >
            <span class="upload-dropzone__tag">文档、图片、视频、设计源文件和压缩包</span>
            <span v-if="materialLimitLabel" class="upload-dropzone__tag"
              >单文件不超过 {{ materialLimitLabel }}</span
            >
          </FileDropZone>
        </el-form-item>
      </el-form>
      <el-progress v-if="state" :percentage="percent" :indeterminate="!total && busy" />
      <p v-if="state" class="hint">
        已传 {{ (uploadedBytes / 1024 / 1024).toFixed(1) }} MB /
        {{ total ? (total / 1024 / 1024).toFixed(1) + ' MB' : '总大小待确认' }}
      </p>
      <p v-if="form.file && !state" class="hint">文件已选择，点击「保存」后开始上传。</p>
      <p role="status" class="transfer-status" :class="canRestart ? 'failed' : phase">
        {{ state }}
      </p>
      <template #footer>
        <el-button :disabled="busy" @click="dialog = false">关闭</el-button
        ><el-button v-if="canPause" @click="upload.pause">暂停</el-button
        ><el-button v-if="canRestart" :disabled="busy || !form.file" @click="restartUpload"
          >重新上传</el-button
        ><el-button v-if="canCancel" type="danger" plain @click="upload.cancel">取消上传</el-button>
        <el-button type="primary" :loading="uploading" @click="save()">
          {{
            phase === 'paused' ? '继续上传' : phase === 'uncertain' ? '查询结果' : '保存'
          }}</el-button
        >
      </template>
    </el-dialog>
    <el-dialog
      v-if="mode === 'teacher'"
      v-model="readersDialog"
      title="学生下载名单"
      width="min(780px,94vw)"
      ><el-table :data="readers"
        ><el-table-column prop="username" label="账号" /><el-table-column
          prop="name"
          label="姓名" /><el-table-column
          prop="download_count"
          label="完整下载次数" /><el-table-column
          prop="first_downloaded_at"
          label="首次下载" /><el-table-column
          prop="last_downloaded_at"
          label="最近下载" /></el-table
    ></el-dialog>
    <DownloadTaskPanel :download-task="downloadTask" />
  </div>
</template>

<style scoped>
.material-toolbar {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
}
.material-upload-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-right: auto;
}
.material-view-actions {
  display: flex;
}
.material-cards {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.material-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
}
.material-card-info {
  display: grid;
  gap: 4px;
  overflow-wrap: anywhere;
}
.material-card-info span {
  color: var(--color-text-muted);
  font-size: 13px;
}
</style>
