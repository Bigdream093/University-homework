<script setup>
import { computed, ref, watch } from 'vue'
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
  cancel,
} = useAsyncList(
  async (signal) => (await api.get(`/courses/${props.courseId}/materials`, { signal })).data,
)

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
const form = ref({ title: '', description: '', file: null })
const materialMaxBytes = computed(() => clientPolicy.materialUploadMaxBytes || 0)
const materialLimitLabel = computed(() => {
  const bytes = materialMaxBytes.value
  if (!bytes) return ''
  return bytes % 1024 ** 3 === 0 ? `${bytes / 1024 ** 3} GB` : `${bytes / 1024 ** 2} MB`
})
const uploading = ref(false)
const upload = useChunkUpload(),
  { percent, state, busy, loaded: uploadedBytes, total, canPause, canCancel } = upload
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
  editId.value = material?.id || null
  form.value = {
    title: material?.title || '',
    description: material?.description || '',
    file: null,
  }
  dialog.value = true
}

async function save() {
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
    if (!['UPLOAD_PAUSED', 'UPLOAD_CANCELLED'].includes(error.code))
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

if (props.mode === 'teacher') useRefresh(load)
else {
  watch(
    () => props.active,
    (active) => {
      if (active) load()
      else cancel()
    },
    { immediate: true },
  )
}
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
    <el-table v-if="materials.length" :data="materials" stripe border>
      <el-table-column prop="title" label="标题" min-width="180" />
      <el-table-column prop="file_name" label="文件" min-width="220" />
      <el-table-column label="大小" width="100">
        <template #default="{ row }">{{ formatFileSize(row.file_size) }}</template>
      </el-table-column>
      <el-table-column
        prop="download_count"
        :label="mode === 'teacher' ? '学生下载次数' : '下载次数'"
        :width="mode === 'teacher' ? 130 : 100"
      />
      <el-table-column prop="created_at" label="上传时间" width="180" />
      <el-table-column v-if="mode === 'teacher'" label="排序" width="190">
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
      <el-table-column label="操作" :width="mode === 'teacher' ? 260 : 100">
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
      :title="editId ? '编辑资料' : '上传资料'"
      width="min(700px, 94vw)"
      append-to-body
    >
      <el-form label-position="top" :disabled="busy">
        <el-form-item label="标题">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="说明（可选）">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="文件">
          <FileDropZone
            v-model="form.file"
            :disabled="busy"
            :placeholder="
              editId ? '不更换文件（如需要请拖拽或重新选择）' : '点击选择或拖拽文件到这里'
            "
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
      <p role="status">{{ state }}</p>
      <template #footer>
        <el-button :disabled="busy" @click="dialog = false">关闭</el-button
        ><el-button v-if="canPause" @click="upload.pause">暂停</el-button
        ><el-button v-if="canCancel" type="danger" plain @click="upload.cancel">取消上传</el-button>
        <el-button type="primary" :loading="uploading" @click="save">保存</el-button>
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
</style>
