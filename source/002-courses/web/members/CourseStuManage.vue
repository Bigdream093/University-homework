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
const credentialText = ref('')
const credentialDialog = ref(false)
function showCredentials(credentials) {
  if (!credentials?.length) return
  credentialText.value = credentials
    .map(({ username, password }) => `${username}\t${password}`)
    .join('\n')
  credentialDialog.value = true
}
async function addStudent() {
  if (addingStudent.value || props.course.status === 'archived') return
  addingStudent.value = true
  try {
    const { data } = await api.post(`/courses/${props.courseId}/students`, studentForm)
    if (data?.temporaryPassword)
      showCredentials([{ username: studentForm.username.trim(), password: data.temporaryPassword }])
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
  importing.value = true
  const formData = new FormData()
  formData.append('file', options.file)
  try {
    const { data } = await api.post(`/courses/${props.courseId}/students/import`, formData)
    showCredentials(data.temporaryCredentials)
    const failed = data.failed?.length || 0
    const message = `新增账号${data.created}人，加入课程${data.joined}人，重新启用并重置密码${data.reactivated || 0}人，跳过重复记录${data.duplicated}条，失败${failed}行`
    if (failed) ElMessage.warning(message)
    else ElMessage.success(message)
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
      const { data } = await api.post(`/students/${student.id}/reset-password`)
      if (data?.temporaryPassword)
        showCredentials([{ username: student.username, password: data.temporaryPassword }])
      ElMessage.success(data?.message || '密码已重置')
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
        ><el-button type="primary" plain>导入Excel名单</el-button></el-upload
      ><span class="hint">A列学号，B列姓名，首行为表头</span>
    </div>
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
  <el-dialog
    v-model="credentialDialog"
    title="学生临时密码"
    width="min(540px,92vw)"
    @closed="credentialText = ''"
  >
    <p>请在关闭前复制，并分别发给对应学生。学生可以登录后自行修改密码。</p>
    <el-input
      :model-value="credentialText"
      type="textarea"
      :rows="8"
      readonly
      aria-label="学号与临时密码"
    />
  </el-dialog>
</template>
