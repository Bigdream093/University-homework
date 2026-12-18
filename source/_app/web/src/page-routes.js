import { createRouter, createWebHistory } from 'vue-router'
import LoginView from '../../../001-identity/web/LoginView.vue'
import { readSession } from '../../../_shared/web/shared/base/session/userSession.js'
import {
  isDesktopWindow,
  replaceWithIdentityPage,
} from '../../../_shared/web/shared/base/session/identityNavigation.js'

const routes = [
  { path: '/', redirect: '/login' },
  { path: '/login', component: LoginView, meta: { public: true } },
  {
    path: '/password',
    component: () => import('../../../001-identity/web/ChangePasswordView.vue'),
  },
  {
    path: '/help',
    component: () => import('../../../../docs/help/HelpView.vue'),
    meta: { public: true },
  },
  {
    path: '/teacher/courses',
    component: () => import('../../../002-courses/web/TchCourses.vue'),
    meta: { role: 'teacher' },
  },
  {
    path: '/teacher/courses/:id',
    component: () => import('../../../_shared/web/pages/TchCourseview.vue'),
    meta: { role: 'teacher' },
  },
  {
    path: '/teacher/assignments/:id',
    component: () => import('../../../006-grading/web/AssignmentSubmissions.vue'),
    meta: { role: 'teacher' },
  },
  {
    path: '/teacher/reviews',
    component: () => import('../../../006-grading/web/ReviewInbox.vue'),
    meta: { role: 'teacher' },
  },
  {
    path: '/student/courses',
    component: () => import('../../../002-courses/web/StuCourses.vue'),
    meta: { role: 'student' },
  },
  {
    path: '/student/courses/:id',
    component: () => import('../../../_shared/web/pages/StuCourseview.vue'),
    meta: { role: 'student' },
  },
  {
    path: '/student/assignments/:id',
    component: () => import('../../../005-submissions/web/StudentSubmit.vue'),
    meta: { role: 'student' },
  },
]
const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

function guardPageAccess(to) {
  const identityPath = to.path.toLowerCase().replace(/\/+$/, '')
  if (['/login', '/password'].includes(identityPath) && to.path !== identityPath) {
    const target = { path: identityPath, query: to.query, hash: to.hash, replace: true }
    if (isDesktopWindow()) {
      replaceWithIdentityPage(router, target)
      return false
    }
    return target
  }
  const user = readSession()?.user
  if (identityPath === '/help' && to.query.scope !== 'login' && user?.role === 'teacher')
    return '/teacher/courses'
  if (to.meta.public) return true
  if (!user) return { path: '/login', query: { redirect: to.fullPath } }
  if (to.meta.role && to.meta.role !== user.role)
    return user.role === 'teacher' ? '/teacher/courses' : '/student/courses'
}

router.beforeEach(guardPageAccess)
export default router
