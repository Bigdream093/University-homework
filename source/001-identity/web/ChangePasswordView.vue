<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { clearSession, readSession } from '../../_shared/web/shared/base/session/userSession.js'
import {
  isDesktopWindow,
  replaceWithIdentityPage,
  savePasswordChangeNotice,
} from '../../_shared/web/shared/base/session/identityNavigation.js'
const form = reactive({ oldPassword: '', newPassword: '', confirm: '' }),
  loading = ref(false),
  route = useRoute(),
  router = useRouter()
function showChangeResult(localUpdateFailed) {
  if (localUpdateFailed) ElMessage.warning('密码已修改，但未能更新本机保存的密码，请手动输入新密码')
  else ElMessage.success('密码已修改，请重新登录')
}
async function save() {
  if (form.newPassword !== form.confirm) return ElMessage.warning('两次输入的新密码不一致')
  if (form.newPassword.length < 6) return ElMessage.warning('新密码至少6位')
  const session = readSession()
  loading.value = true
  try {
    await api.put('/auth/password', form)
    if (readSession() !== session) return
    const username = session?.user.username
    const desktop = window.kexuDesktop
    let localUpdateFailed = false
    if (desktop?.getSavedCredentials && desktop?.saveCredentials && username) {
      try {
        const saved = await desktop.getSavedCredentials()
        if (saved?.available !== true) localUpdateFailed = true
        else if (
          saved.credentials?.username?.trim().toLowerCase() === username.trim().toLowerCase()
        ) {
          const result = await desktop.saveCredentials({
            username,
            password: form.newPassword,
            remember: true,
          })
          localUpdateFailed = result?.available === false
        }
      } catch {
        localUpdateFailed = true
      }
    }
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    const target = { path: '/login', query: redirect ? { redirect } : {} }
    if (!clearSession(session)) return
    if (isDesktopWindow()) {
      if (!savePasswordChangeNotice(localUpdateFailed)) showChangeResult(localUpdateFailed)
      replaceWithIdentityPage(router, target)
      return
    }
    showChangeResult(localUpdateFailed)
    void router.push(target)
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
        <p>新密码至少 6 位，不能与原密码相同</p>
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
        ><el-button type="primary" :loading="loading" @click="save">保存新密码</el-button></el-form
      >
    </div>
  </div>
</template>
