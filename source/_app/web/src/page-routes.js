import { createRouter, createWebHistory } from 'vue-router'
import LoginView from '../../../001-identity/web/LoginView.vue'
import { readSession } from '../../../_shared/web/shared/base/session/userSession.js'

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
  if (to.meta.public) return true
  const user = readSession()?.user
  if (!user) return { path: '/login', query: { redirect: to.fullPath } }
  if (to.meta.role && to.meta.role !== user.role)
    return user.role === 'teacher' ? '/teacher/courses' : '/student/courses'
}

router.beforeEach(guardPageAccess)
export default router
