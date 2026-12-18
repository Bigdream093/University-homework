<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { saveSession } from '../../_shared/web/shared/base/session/userSession.js'
import {
  consumePasswordChangeNotice,
  isDesktopWindow,
} from '../../_shared/web/shared/base/session/identityNavigation.js'

const form = reactive({ username: '', password: '' })
const showPassword = ref(false)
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
const rememberPassword = ref(false)
const savedCredentialAvailable = ref(false)
const savedCredentialUsername = ref('')
const credentialStorageAvailable = ref(false)
const desktop = isDesktopWindow()
const checkingCredentials = ref(desktop)
const credentialIssue = ref('')
const credentialHints = {
  page_unavailable: '当前页面无法使用 Windows 保存的密码，请手动登录。',
  bridge_unavailable: '当前客户端无法读取保存的密码，请手动登录。',
  storage_unavailable: '暂时无法读取 Windows 保存的密码，仍可手动登录。',
  invalid_record: '已保存的登录信息无效，请手动登录后重新保存。',
}
const credentialHint = computed(() =>
  checkingCredentials.value
    ? '正在读取 Windows 保存的密码…'
    : credentialHints[credentialIssue.value],
)
function desktopErrorText(error) {
  return typeof error === 'string' ? error : error?.message || ''
}
function desktopCredentialIssue(error) {
  const message = desktopErrorText(error)
  if (/not allowed by ACL|command .*not found/i.test(message)) return 'bridge_unavailable'
  if (/当前页面|当前窗口|服务器地址|当前服务器登录页/.test(message)) return 'page_unavailable'
  return 'storage_unavailable'
}
const useSavedPassword = computed(
  () =>
    savedCredentialAvailable.value &&
    rememberPassword.value &&
    form.username === savedCredentialUsername.value &&
    !form.password,
)

const canTogglePassword = computed(() => form.password.length > 0)
const passwordToggleLabel = computed(() => (showPassword.value ? '隐藏密码' : '显示密码'))

watch(
  () => form.password,
  (password) => {
    if (!password) showPassword.value = false
  },
)

function togglePasswordVisibility() {
  if (canTogglePassword.value) showPassword.value = !showPassword.value
}

const router = useRouter()
const route = useRoute()
const desktopCredentialSupported = [
  'getSavedCredentials',
  'saveCredentials',
  'clearCredentials',
].every((method) => typeof window.kexuDesktop?.[method] === 'function')

async function loadDesktopCredentials() {
  if (!desktop) return
  checkingCredentials.value = true
  credentialStorageAvailable.value = false
  credentialIssue.value = ''
  try {
    if (!desktopCredentialSupported) {
      credentialIssue.value = 'bridge_unavailable'
      return
    }
    const result = await window.kexuDesktop.getSavedCredentials()
    credentialStorageAvailable.value = !!result?.available
    if (result?.status === 'invalid_record') credentialIssue.value = 'invalid_record'
    else if (!credentialStorageAvailable.value)
      credentialIssue.value =
        result?.status === 'page_unavailable' ? 'page_unavailable' : 'storage_unavailable'
    const savedUsername = result?.credentials?.username || ''
    savedCredentialUsername.value = credentialStorageAvailable.value ? savedUsername : ''
    savedCredentialAvailable.value = Boolean(savedCredentialUsername.value)
    rememberPassword.value = savedCredentialAvailable.value
    if (savedCredentialAvailable.value && !form.username && !form.password) {
      form.username = savedUsername
    }
  } catch (error) {
    credentialIssue.value = desktopCredentialIssue(error)
    savedCredentialUsername.value = ''
    savedCredentialAvailable.value = false
    rememberPassword.value = false
  } finally {
    checkingCredentials.value = false
  }
}

onMounted(() => {
  const notice = consumePasswordChangeNotice()
  if (notice === 'local-update-failed')
    ElMessage.warning('密码已修改，但未能更新本机保存的密码，请手动输入新密码')
  else if (notice === 'changed') ElMessage.success('密码已修改，请重新登录')
  if (!desktop) return
  try {
    localStorage.removeItem('course-assistant.desktop.rememberedUsername')
  } catch {
    /* optional */
  }
  void loadDesktopCredentials()
})

async function clearSavedCredentials() {
  if (!desktopCredentialSupported) return
  try {
    await window.kexuDesktop.clearCredentials()
    if (form.username === savedCredentialUsername.value) form.username = ''
    savedCredentialAvailable.value = false
    savedCredentialUsername.value = ''
    rememberPassword.value = false
    form.password = ''
    ElMessage.success('已清除保存的账号和密码')
  } catch {
    ElMessage.warning('清除保存的账号和密码失败，请重试')
  }
}

async function toggleRememberPassword() {
  if (!rememberPassword.value && savedCredentialAvailable.value) {
    try {
      await window.kexuDesktop.clearCredentials()
      savedCredentialAvailable.value = false
      savedCredentialUsername.value = ''
    } catch {
      ElMessage.warning('清除保存的账号和密码失败，请重试')
    }
  }
}

async function persistCredentials(user, password) {
  if (!credentialStorageAvailable.value) return
  try {
    if (rememberPassword.value) {
      const result = await window.kexuDesktop.saveCredentials({
        username: user.username,
        password,
        remember: true,
      })
      if (result?.available === false) throw new Error('当前页面无法保存 Windows 凭据')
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

async function loginWithSavedPassword(username) {
  let result
  try {
    if (typeof window.kexuDesktop?.loginWithSavedPassword !== 'function')
      throw new Error('command login_with_saved_password not found')
    result = await window.kexuDesktop.loginWithSavedPassword(username)
  } catch (error) {
    const text = desktopErrorText(error)
    if (desktopCredentialIssue(error) === 'bridge_unavailable')
      throw new Error('当前 Windows 客户端不能使用已保存的密码，请手动输入密码', { cause: error })
    throw new Error(text === '请重新输入密码' ? text : '无法使用已保存的密码，请手动输入密码', {
      cause: error,
    })
  }
  const { status, data } = result
  if (status !== 200) {
    const error = new Error(data?.message || '登录失败')
    error.response = { status, data }
    throw error
  }
  return { data }
}

async function login() {
  updateRetryClock()
  if (checkingCredentials.value || loading.value || retrySeconds.value > 0) return
  const username = form.username
  const password = form.password
  const useStored = useSavedPassword.value
  loading.value = true
  try {
    const {
      data: { token, user },
    } = useStored
      ? await loginWithSavedPassword(username)
      : await api.post(
          '/auth/login',
          { username, password },
          {
            skipSessionExpiry: true,
          },
        )
    saveSession(token, user)
    if (!useStored) await persistCredentials(user, password)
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
      useStored &&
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
        <span class="badge login-brand-badge">作业提交 · 通知查看 · 资料下载</span>
        <h1><span>让教学更有序，</span><span>让学习更高效</span></h1>
        <p>
          教师轻松管理课程与作业，<br />
          学生随时查看作业和资料。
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
              :type="showPassword ? 'text' : 'password'"
              :placeholder="useSavedPassword ? '••••••••' : '请输入密码'"
              autocomplete="current-password"
            >
              <template #suffix>
                <button
                  type="button"
                  class="password-toggle"
                  :aria-label="useSavedPassword ? '已保存密码，可直接登录' : passwordToggleLabel"
                  :aria-pressed="showPassword"
                  :disabled="!canTogglePassword"
                  :title="useSavedPassword ? '已保存密码，可直接登录' : passwordToggleLabel"
                  @mousedown.prevent
                  @click="togglePasswordVisibility"
                >
                  <svg viewBox="0 0 1024 1024" aria-hidden="true">
                    <path
                      v-if="showPassword"
                      fill="currentColor"
                      d="M512 160c320 0 512 352 512 352S832 864 512 864 0 512 0 512s192-352 512-352m0 64c-225.28 0-384.128 208.064-436.8 288 52.608 79.872 211.456 288 436.8 288 225.28 0 384.128-208.064 436.8-288-52.608-79.872-211.456-288-436.8-288m0 64a224 224 0 1 1 0 448 224 224 0 0 1 0-448m0 64a160.19 160.19 0 0 0-160 160c0 88.192 71.744 160 160 160s160-71.808 160-160-71.744-160-160-160"
                    />
                    <template v-else>
                      <path
                        fill="currentColor"
                        d="M876.8 156.8c0-9.6-3.2-16-9.6-22.4s-12.8-9.6-22.4-9.6-16 3.2-22.4 9.6L736 220.8c-64-32-137.6-51.2-224-60.8-160 16-288 73.6-377.6 176S0 496 0 512s48 73.6 134.4 176c22.4 25.6 44.8 48 73.6 67.2l-86.4 89.6c-6.4 6.4-9.6 12.8-9.6 22.4s3.2 16 9.6 22.4 12.8 9.6 22.4 9.6 16-3.2 22.4-9.6l704-710.4c3.2-6.4 6.4-12.8 6.4-22.4m-646.4 528Q115.2 579.2 76.8 512q43.2-72 153.6-172.8C304 272 400 230.4 512 224c64 3.2 124.8 19.2 176 44.8l-54.4 54.4C598.4 300.8 560 288 512 288c-64 0-115.2 22.4-160 64s-64 96-64 160c0 48 12.8 89.6 35.2 124.8L256 707.2c-9.6-6.4-19.2-16-25.6-22.4m140.8-96Q352 555.2 352 512c0-44.8 16-83.2 48-112s67.2-48 112-48c28.8 0 54.4 6.4 73.6 19.2zM889.599 336c-12.8-16-28.8-28.8-41.6-41.6l-48 48c73.6 67.2 124.8 124.8 150.4 169.6q-43.2 72-153.6 172.8c-73.6 67.2-172.8 108.8-284.8 115.2-51.2-3.2-99.2-12.8-140.8-28.8l-48 48c57.6 22.4 118.4 38.4 188.8 44.8 160-16 288-73.6 377.6-176S1024 528 1024 512s-48.001-73.6-134.401-176"
                      />
                      <path
                        fill="currentColor"
                        d="M511.998 672c-12.8 0-25.6-3.2-38.4-6.4l-51.2 51.2c28.8 12.8 57.6 19.2 89.6 19.2 64 0 115.2-22.4 160-64 41.6-41.6 64-96 64-160 0-32-6.4-64-19.2-89.6l-51.2 51.2c3.2 12.8 6.4 25.6 6.4 38.4 0 44.8-16 83.2-48 112s-67.2 48-112 48"
                      />
                    </template>
                  </svg>
                </button>
              </template>
            </el-input>
          </el-form-item>
          <div v-if="desktop" class="credential-controls">
            <el-checkbox
              v-model="rememberPassword"
              :disabled="loading || checkingCredentials || !credentialStorageAvailable"
              @change="toggleRememberPassword"
            >
              记住账号和密码
            </el-checkbox>
            <el-button
              v-if="savedCredentialAvailable"
              class="credential-clear-button"
              plain
              size="small"
              :disabled="loading"
              @click="clearSavedCredentials"
              >清除已保存的账号和密码</el-button
            >
            <template v-if="credentialHint">
              <span role="status">{{ credentialHint }}</span>
              <el-button
                v-if="!checkingCredentials && credentialIssue === 'storage_unavailable'"
                link
                size="small"
                :disabled="loading"
                @click="loadDesktopCredentials"
                >重试</el-button
              >
            </template>
          </div>
          <el-button
            native-type="submit"
            type="primary"
            size="large"
            :loading="loading"
            :disabled="checkingCredentials || Boolean(retryCountdown)"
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

.password-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-left: 6px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
}

.password-toggle:not(:disabled):hover {
  color: var(--color-text-secondary);
}

.password-toggle:disabled {
  opacity: 0.55;
  cursor: default;
}

.password-toggle:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 1px;
}

.password-toggle svg {
  display: block;
  width: 16px;
  height: 16px;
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
