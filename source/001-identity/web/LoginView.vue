<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { saveSession } from '../../_shared/web/shared/base/session/userSession.js'

const form = reactive({ username: '', password: '' })
const loading = ref(false)
const visibleRetryThreshold = 120
const accountRetries = reactive(new Map())
const addressRetry = ref(null)
const retryClock = ref(Date.now())
const currentRetry = computed(() => {
  const accountRetry = accountRetries.get(form.username.trim().toLowerCase())
  if ((addressRetry.value?.until ?? 0) > (accountRetry?.until ?? 0)) return addressRetry.value
  return accountRetry
})
const retrySeconds = computed(() => {
  const deadline = currentRetry.value?.until ?? 0
  return Math.max(0, Math.ceil((deadline - retryClock.value) / 1000))
})
const retryCountdown = computed(() => {
  if (!currentRetry.value?.showCountdown || retrySeconds.value === 0) return ''
  const minutes = Math.floor(retrySeconds.value / 60)
  const seconds = retrySeconds.value % 60
  return [minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
})
let retryTimer
const rememberPassword = ref(true)
const savedCredentialAvailable = ref(false)
const savedCredentialUsername = ref('')
const credentialStorageAvailable = ref(false)
const router = useRouter()
const route = useRoute()
const desktopCredentialSupported = [
  'getSavedCredentials',
  'saveCredentials',
  'clearCredentials',
].every((method) => typeof window.kexuDesktop?.[method] === 'function')

onMounted(async () => {
  if (!desktopCredentialSupported) return
  try {
    const result = await window.kexuDesktop.getSavedCredentials()
    credentialStorageAvailable.value = !!result.available
    if (result.available && result.credentials) {
      form.username = result.credentials.username || ''
      form.password = result.credentials.password || ''
      savedCredentialUsername.value = result.credentials.username || ''
      rememberPassword.value = true
      savedCredentialAvailable.value = true
    }
  } catch {
    // 密码记忆不可用时仍可手动登录。
  }
})

async function clearSavedCredentials() {
  if (!desktopCredentialSupported) return
  try {
    await window.kexuDesktop.clearCredentials()
    savedCredentialAvailable.value = false
    savedCredentialUsername.value = ''
    rememberPassword.value = false
    form.password = ''
    ElMessage.success('已清除保存的密码')
  } catch {
    ElMessage.warning('清除保存的密码失败，请重试')
  }
}

async function toggleRememberPassword() {
  if (!rememberPassword.value && savedCredentialAvailable.value) {
    try {
      await window.kexuDesktop.clearCredentials()
      savedCredentialAvailable.value = false
      savedCredentialUsername.value = ''
    } catch {
      ElMessage.warning('清除保存的密码失败，请重试')
    }
  }
}

async function persistCredentials(user, password) {
  if (!desktopCredentialSupported || !credentialStorageAvailable.value) return
  try {
    if (rememberPassword.value) {
      await window.kexuDesktop.saveCredentials({
        username: user.username,
        password,
        remember: true,
      })
      savedCredentialAvailable.value = true
      savedCredentialUsername.value = user.username
    } else {
      await window.kexuDesktop.clearCredentials()
      savedCredentialAvailable.value = false
      savedCredentialUsername.value = ''
    }
  } catch {
    ElMessage.warning('登录成功，但保存密码失败')
  }
}

function updateRetryClock() {
  retryClock.value = Date.now()
  for (const [account, retry] of accountRetries)
    if (retry.until <= retryClock.value) accountRetries.delete(account)
  if (addressRetry.value && addressRetry.value.until <= retryClock.value) addressRetry.value = null
  if (!accountRetries.size && !addressRetry.value) {
    window.clearInterval(retryTimer)
    retryTimer = undefined
  }
}

function retryFrom(seconds) {
  return {
    until: retryClock.value + seconds * 1000,
    showCountdown: seconds >= visibleRetryThreshold,
  }
}

onBeforeUnmount(() => window.clearInterval(retryTimer))

async function login() {
  updateRetryClock()
  if (loading.value || retrySeconds.value > 0) return
  const username = form.username
  const password = form.password
  loading.value = true
  try {
    const {
      data: { token, user },
    } = await api.post(
      '/auth/login',
      { username, password },
      {
        skipSessionExpiry: true,
      },
    )
    saveSession(token, user)
    await persistCredentials(user, password)
    const requested =
      typeof route.query.redirect === 'string' &&
      route.query.redirect.startsWith('/') &&
      !route.query.redirect.startsWith('//') &&
      !route.query.redirect.startsWith('/login')
        ? route.query.redirect
        : ''
    const destination =
      requested || (user.role === 'teacher' ? '/teacher/courses' : '/student/courses')
    router.push(destination)
  } catch (error) {
    const { accountRetryAfter = 0, addressRetryAfter = 0 } = error?.response?.data ?? {}
    const waitSeconds = Math.max(accountRetryAfter, addressRetryAfter)
    updateRetryClock()
    if (accountRetryAfter > 0)
      accountRetries.set(username.trim().toLowerCase(), retryFrom(accountRetryAfter))
    if (addressRetryAfter > 0) addressRetry.value = retryFrom(addressRetryAfter)
    if (retryTimer === undefined && waitSeconds > 0)
      retryTimer = window.setInterval(updateRetryClock, 250)
    if (
      savedCredentialAvailable.value &&
      error?.response?.status === 401 &&
      savedCredentialUsername.value.trim().toLowerCase() === username.trim().toLowerCase()
    ) {
      try {
        await window.kexuDesktop.clearCredentials()
        savedCredentialAvailable.value = false
        savedCredentialUsername.value = ''
        if (form.username === username && form.password === password) form.password = ''
      } catch {
        // Keep the login error visible even if a stale credential cannot be removed.
      }
    }
    if (
      waitSeconds < visibleRetryThreshold &&
      (error?.response?.status !== 429 || waitSeconds === 0)
    )
      ElMessage.error(messageOf(error))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <section class="login-hero">
      <div class="brand">
        <img class="brand-mark" src="/course-assistant.svg" width="40" height="40" alt="" />
        <span>
          <strong>课程助手</strong>
          <small>课程与作业管理</small>
        </span>
      </div>
      <div class="hero-copy">
        <span class="badge login-brand-badge">布置有序 · 批改清晰 · 成绩可查</span>
        <h1><span>从布置到评分，</span><span>管好每次作业</span></h1>
        <p>
          作业发布、提交与批改集中管理，<br />
          课程成绩统一归档，让日常教学更有条理。
        </p>
      </div>
    </section>
    <section class="login-card">
      <div class="login-form">
        <h2>欢迎回来</h2>
        <p>请使用教师工号或学生学号登录</p>
        <el-form label-position="top" @submit.prevent="login">
          <el-form-item label="账号"
            ><el-input
              v-model="form.username"
              size="large"
              placeholder="教师工号 / 学生学号"
              autocomplete="username"
          /></el-form-item>
          <el-form-item label="密码"
            ><el-input
              v-model="form.password"
              size="large"
              type="password"
              show-password
              placeholder="请输入密码"
              autocomplete="current-password"
          /></el-form-item>
          <div
            v-if="desktopCredentialSupported && credentialStorageAvailable"
            class="credential-controls"
          >
            <el-checkbox v-model="rememberPassword" @change="toggleRememberPassword">
              记住账号和密码
            </el-checkbox>
            <el-button
              v-if="savedCredentialAvailable"
              class="credential-clear-button"
              plain
              size="small"
              @click="clearSavedCredentials"
              >清除已保存密码</el-button
            >
          </div>
          <el-button
            native-type="submit"
            type="primary"
            size="large"
            :loading="loading"
            :disabled="Boolean(retryCountdown)"
            :class="{ 'login-retry-button': retryCountdown }"
          >
            <template v-if="retryCountdown">
              <span aria-hidden="true">🔒</span> {{ retryCountdown }} 后可重试
            </template>
            <template v-else>进入课程助手</template>
          </el-button>
          <p v-if="retryCountdown" class="login-retry-hint" role="status">
            登录尝试次数过多，请等倒计时结束后再试。
          </p>
        </el-form>
        <div class="demo-box">首次登录请使用管理员发放的凭据。</div>
      </div>
    </section>
    <router-link
      :to="{
        path: '/help',
        query: { scope: 'login' },
      }"
      class="login-help-button"
      >登录帮助</router-link
    >
  </div>
</template>

<style scoped>
.login-hero .brand strong {
  color: var(--color-on-primary);
}
.login-hero .brand small,
.login-brand-badge {
  color: var(--color-on-brand-muted);
}
.login-brand-badge {
  background: var(--color-primary-active);
}
.login-retry-button:disabled {
  background-color: var(--color-surface-subtle);
  border-color: var(--color-disabled-bg);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

.login-retry-hint {
  margin: 8px 0 0;
  color: var(--color-text-secondary);
  font-size: 13px;
  line-height: 1.5;
}

.login-help-button {
  display: inline-flex;
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 5;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  padding: 0 14px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
  color: var(--color-primary);
  font-size: inherit;
  line-height: 1;
  text-decoration: none;
  transition:
    background-color 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease;
}

.login-help-button:hover {
  border-color: var(--color-primary-border);
  background: var(--color-primary-soft);
}

.login-help-button:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.login-hero .brand,
.login-hero .hero-copy {
  position: relative;
  z-index: 1;
}

.login-hero .hero-copy {
  margin: auto 0;
}

.login-hero .hero-copy .badge {
  margin-bottom: 30px;
}

.login-hero h1 {
  font-size: clamp(40px, 3.2vw, 52px);
  line-height: 1.18;
  letter-spacing: -1.5px;
  margin-bottom: 28px;
}

.login-hero .hero-copy p {
  margin: 0;
}

.login-hero h1 span {
  display: block;
  white-space: nowrap;
}

.credential-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 38px;
  padding: 0;
  flex-wrap: wrap;
  margin: 2px 0 18px;
  background: transparent;
  border: 0;
}

.credential-controls .el-checkbox {
  flex: 1;
  min-width: 0;
  margin: 0;
}

.credential-controls :deep(.el-checkbox__label) {
  padding-left: 8px;
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
}

.credential-controls :deep(.el-checkbox__input.is-checked .el-checkbox__inner) {
  background-color: var(--color-primary);
  border-color: var(--color-primary);
}

.credential-controls :deep(.el-checkbox__input.is-checked + .el-checkbox__label) {
  color: var(--color-text);
}

.credential-controls :deep(.credential-clear-button.el-button) {
  flex: none;
  width: auto;
  margin: 0;
  padding: 0 10px;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border-color: var(--color-border);
  border-radius: 8px;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}

.credential-controls :deep(.credential-clear-button.el-button:hover) {
  color: var(--color-primary);
  background: var(--color-primary-soft);
  border-color: var(--color-primary-border);
}

.credential-controls :deep(.credential-clear-button.el-button:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

@media (max-width: 420px) {
  .credential-controls {
    gap: 6px;
    padding: 0;
  }

  .credential-controls :deep(.el-checkbox__label) {
    padding-left: 6px;
    font-size: 12px;
  }

  .credential-controls :deep(.credential-clear-button.el-button) {
    padding: 0 7px;
  }
}

@media (max-width: 800px) {
  .login-hero h1 {
    font-size: clamp(30px, 9vw, 40px);
  }

  .login-hero h1 span {
    white-space: normal;
  }
}
</style>
