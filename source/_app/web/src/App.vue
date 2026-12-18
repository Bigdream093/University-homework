<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { clearSession, readSession } from '../../../_shared/web/shared/base/session/userSession.js'
import {
  isDesktopWindow,
  replaceWithIdentityPage,
} from '../../../_shared/web/shared/base/session/identityNavigation.js'
const route = useRoute(),
  router = useRouter()
const user = computed(() => readSession()?.user ?? null)
const menuOpen = ref(false)
const showShell = computed(
  () =>
    route.path !== '/login' &&
    !(route.path === '/help' && route.query.scope === 'login') &&
    user.value,
)
function home() {
  router.push(user.value.role === 'teacher' ? '/teacher/courses' : '/student/courses')
}
function logout() {
  clearSession()
  if (isDesktopWindow()) {
    replaceWithIdentityPage(router, '/login')
    return
  }
  void router.push('/login')
}
</script>

<template>
  <div class="app-shell" :class="{ 'no-shell': !showShell }">
    <header v-if="showShell" class="topbar">
      <button class="brand" type="button" aria-label="课程助手首页" @click="home">
        <img class="brand-mark" src="/course-assistant.svg" width="40" height="40" alt="" />
        <span><strong>课程助手</strong><small>课程与作业管理</small></span>
      </button>
      <button
        class="mobile-nav-toggle"
        type="button"
        :aria-expanded="menuOpen"
        aria-controls="main-navigation"
        @click="menuOpen = !menuOpen"
      >
        菜单
      </button>
      <nav id="main-navigation" :class="{ 'mobile-open': menuOpen }" @click="menuOpen = false">
        <button @click="home">{{ user.role === 'teacher' ? '课程管理' : '我的课程' }}</button
        ><button v-if="user.role === 'student'" @click="router.push('/help')">帮助</button
        ><button @click="router.push('/password')">修改密码</button>
      </nav>
      <div class="user-chip">
        <span class="avatar">{{ user?.name?.slice(0, 1) || '?' }}</span
        ><span
          ><b>{{ user?.name || '用户' }}</b
          ><small>{{ user?.role === 'teacher' ? '教师' : user?.username }}</small></span
        ><button @click="logout">退出</button>
      </div>
    </header>
    <main :class="{ 'page-wrap': showShell }"><router-view /></main>
  </div>
</template>
<style>
.mobile-nav-toggle {
  display: none;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-primary);
  padding: 7px 10px;
}
@media (max-width: 800px) {
  .mobile-nav-toggle {
    display: block;
    margin-left: auto;
  }
  .topbar nav.mobile-open {
    display: flex;
    flex-direction: column;
    position: absolute;
    top: calc(100% + 4px);
    right: 16px;
    min-width: 150px;
    padding: 6px;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-surface);
    box-shadow: 0 8px 20px var(--color-shadow);
  }
  .topbar nav.mobile-open button {
    text-align: left;
  }
}
@media print {
  .topbar {
    display: none !important;
  }
}
</style>
