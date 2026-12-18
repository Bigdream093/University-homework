<script setup>
import { reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'
import { isDialogDismissal } from '../../../_shared/web/shared/ui/interaction/dialog.js'
const props = defineProps({
  visible: Boolean,
  courseId: { type: [String, Number], required: true },
  course: { type: Object, required: true },
  students: { type: Array, required: true },
})
const emit = defineEmits(['changed'])
const studentDialog = ref(false)
const addingStudent = ref(false)
const updatingStudent = ref(false)
const studentForm = reactive({ username: '', name: '' })
const importing = ref(false)
const importResult = ref(null)
async function addStudent() {
  if (addingStudent.value || props.course.status === 'archived') return
  addingStudent.value = true
  try {
    await api.post(`/courses/${props.courseId}/students`, studentForm)
    studentDialog.value = false
    Object.assign(studentForm, { username: '', name: '' })
    ElMessage.success('学生已加入')
    emit('changed')
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    addingStudent.value = false
  }
}
async function importFile(options) {
  if (importing.value || props.course.status === 'archived') {
    options.onError(new Error('当前无法导入名单'))
    return
  }
  importResult.value = null
  importing.value = true
  const formData = new FormData()
  formData.append('file', options.file)
  try {
    const { data } = await api.post(`/courses/${props.courseId}/students/import`, formData)
    const failed = data.failed?.length || 0
    const message = `新增账号${data.created}人，加入课程${data.joined}人，重新启用并重置密码${data.reactivated || 0}人，跳过重复记录${data.duplicated}条，失败${failed}行`
    importResult.value = { name: options.file.name, message, failed: data.failed || [] }
    options.onSuccess()
    emit('changed')
  } catch (error) {
    options.onError(error)
    ElMessage.error(messageOf(error))
  } finally {
    importing.value = false
  }
}
async function studentAction(student, action) {
  if (updatingStudent.value || props.course.status === 'archived') return
  updatingStudent.value = true
  try {
    if (action === 'withdraw') {
      await ElMessageBox.confirm(
        `确认让 ${student.name}（${student.username}）退选？将清理该生在本课程的个人作业、成绩和相关记录，保留已发布分组作业的历史记录。`,
        '退选并清理',
        { type: 'warning', confirmButtonText: '确认退选', cancelButtonText: '取消' },
      )
      const { data } = await api.delete(`/courses/${props.courseId}/students/${student.id}`)
      ElMessage.success(data.message)
    } else {
      await ElMessageBox.confirm(
        `确定将 ${student.name}（学号：${student.username}）的密码重置为 123456 吗？重置后，原密码将立即失效。`,
        '确认重置密码',
        { type: 'warning', confirmButtonText: '确认重置', cancelButtonText: '取消' },
      )
      const { data } = await api.post(`/students/${student.id}/reset-password`)
      ElMessage.success(data.message)
    }
    emit('changed')
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  } finally {
    updatingStudent.value = false
  }
}
</script>
<template>
  <div v-show="visible" class="panel">
    <div class="toolbar">
      <el-button :disabled="course.status === 'archived'" @click="studentDialog = true"
        >手动添加</el-button
      ><el-upload
        :show-file-list="false"
        accept=".xlsx"
        :disabled="course.status === 'archived' || importing"
        :http-request="importFile"
        ><el-button type="primary" plain :loading="importing">{{
          importing ? '正在导入…' : '导入学生名单'
        }}</el-button></el-upload
      ><span class="hint">仅支持 .xlsx，首行为表头，A 列学号，B 列姓名</span>
    </div>
    <el-alert
      v-if="importResult"
      :title="'导入结果 · ' + importResult.name"
      :type="importResult.failed.length ? 'warning' : 'success'"
      @close="importResult = null"
      style="margin-bottom: 12px"
      show-icon
    >
      <p style="margin: 4px 0">{{ importResult.message }}</p>
      <div v-if="importResult.failed.length" style="max-height: 150px; overflow: auto">
        <div v-for="item in importResult.failed" :key="item.row">
          第 {{ item.row }} 行 · {{ item.reason }}
        </div>
      </div>
    </el-alert>
    <el-table :data="students" stripe
      ><el-table-column prop="username" label="学号" /><el-table-column
        prop="name"
        label="姓名"
      /><el-table-column prop="submission_count" label="已交作业" /><el-table-column label="状态"
        ><template #default="{ row }"
          ><el-tag :type="row.status === 'active' ? 'success' : 'info'">{{
            row.status === 'active' ? '正常' : '停用'
          }}</el-tag></template
        ></el-table-column
      ><el-table-column label="操作" width="190"
        ><template #default="{ row }"
          ><el-button
            link
            :disabled="course.status === 'archived' || updatingStudent"
            @click="studentAction(row, 'reset')"
            >重置密码</el-button
          ><el-button
            link
            type="danger"
            :disabled="course.status === 'archived' || updatingStudent"
            @click="studentAction(row, 'withdraw')"
            >退选并清理</el-button
          ></template
        ></el-table-column
      ></el-table
    >
  </div>
  <el-dialog v-model="studentDialog" title="添加学生" width="min(460px,92vw)"
    ><el-form label-position="top"
      ><el-form-item label="学号"><el-input v-model="studentForm.username" /></el-form-item
      ><el-form-item label="姓名"><el-input v-model="studentForm.name" /></el-form-item></el-form
    ><template #footer
      ><el-button :disabled="addingStudent" @click="studentDialog = false">取消</el-button
      ><el-button type="primary" :loading="addingStudent" @click="addStudent"
        >添加</el-button
      ></template
    ></el-dialog
  >
</template>
