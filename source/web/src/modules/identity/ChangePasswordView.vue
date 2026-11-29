<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../shared/base/api/apiRequest.js'
import { clearSession, readSession } from '../../shared/base/session/userSession.js'
const form = reactive({ oldPassword: '', newPassword: '', confirm: '' }),
  loading = ref(false),
  route = useRoute(),
  router = useRouter()
async function save() {
  if (form.newPassword !== form.confirm) return ElMessage.warning('两次输入的新密码不一致')
  const session = readSession()
  loading.value = true
  try {
    await api.put('/auth/password', form)
    if (readSession() !== session) return
    const username = session?.user.username
    const desktop = window.kexuDesktop
    if (desktop?.getSavedCredentials && desktop?.saveCredentials && username) {
      try {
        const saved = await desktop.getSavedCredentials()
        if (saved.credentials?.username?.trim().toLowerCase() === username.trim().toLowerCase())
          await desktop.saveCredentials({
            username,
            password: form.newPassword,
            remember: true,
          })
      } catch {
        // 密码修改成功不依赖本地密码存储。
      }
    }
    ElMessage.success('密码已修改，请重新登录')
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    if (clearSession(session)) router.push({ path: '/login', query: redirect ? { redirect } : {} })
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    loading.value = false
  }
}
</script>
<template>
  <div>
    <div class="page-head">
      <div>
        <h1>修改密码</h1>
        <p>建议使用至少8位且不易猜测的密码</p>
      </div>
    </div>
    <div class="panel" style="max-width: 520px">
      <el-form label-position="top"
        ><el-form-item label="原密码"
          ><el-input
            v-model="form.oldPassword"
            type="password"
            show-password
            autocomplete="current-password" /></el-form-item
        ><el-form-item label="新密码"
          ><el-input
            v-model="form.newPassword"
            type="password"
            show-password
            autocomplete="new-password" /></el-form-item
        ><el-form-item label="确认新密码"
          ><el-input
            v-model="form.confirm"
            type="password"
            show-password
            autocomplete="new-password" /></el-form-item
        ><el-button type="primary" color="var(--green)" :loading="loading" @click="save"
          >保存新密码</el-button
        ></el-form
      >
    </div>
  </div>
</template>
