<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { readToken } from '../../base/session/userSession.js'
import { messageOf } from '../../base/api/apiRequest.js'

const desktop = window.mohenDesktop
const visible = ref(false)
const loading = ref(false)
const error = ref('')
const records = ref([])
const statusLabels = {
  available: '已下载',
  missing: '文件已移动或删除',
  unavailable: '暂时无法访问保存位置',
}

async function showHistory() {
  visible.value = true
  loading.value = true
  error.value = ''
  records.value = []
  try {
    records.value = await desktop.listCompletedDownloads(readToken())
  } catch (cause) {
    error.value = messageOf(cause)
  } finally {
    loading.value = false
  }
}

async function locate(record) {
  try {
    const { status, location } = await desktop.openCompletedDownloadFolder(
      record.requestId,
      readToken(),
    )
    record.status = status
    if (location === 'folder') ElMessage.warning('未能选中文件，已打开实际保存文件夹')
  } catch (cause) {
    ElMessage.error(messageOf(cause))
  }
}

async function openLegacyFolder() {
  try {
    await desktop.openDownloadsFolder()
  } catch (cause) {
    ElMessage.error(messageOf(cause))
  }
}
</script>

<template>
  <el-button v-if="desktop?.listCompletedDownloads" plain @click="showHistory">
    查看已下载
  </el-button>
  <el-button v-else-if="desktop?.openDownloadsFolder" plain @click="openLegacyFolder">
    打开下载文件夹
  </el-button>
  <el-dialog
    v-if="desktop?.listCompletedDownloads"
    v-model="visible"
    title="查看已下载"
    width="min(740px, 94vw)"
    append-to-body
  >
    <p v-if="loading" role="status">正在加载下载记录…</p>
    <el-alert v-else-if="error" :title="error" type="error" :closable="false" />
    <el-table v-else :data="records" empty-text="暂无下载记录">
      <el-table-column prop="fileName" label="文件" min-width="150" show-overflow-tooltip />
      <el-table-column label="下载时间" min-width="160">
        <template #default="{ row }">{{ new Date(row.completedAt).toLocaleString() }}</template>
      </el-table-column>
      <el-table-column label="状态" min-width="105">
        <template #default="{ row }">{{ statusLabels[row.status] }}</template>
      </el-table-column>
      <el-table-column label="操作" min-width="140">
        <template #default="{ row }">
          <el-button
            link
            type="primary"
            :disabled="row.status !== 'available'"
            @click="locate(row)"
          >
            在文件夹中显示
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </el-dialog>
</template>
