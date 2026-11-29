import { createRouter, createWebHistory } from 'vue-router'
import LoginView from './modules/auth/LoginView.vue'
import { readSession } from './shared/base/session/userSession.js'

const routes = [
  { path: '/', redirect: '/login' },
  { path: '/login', component: LoginView, meta: { public: true } },
  { path: '/password', component: () => import('./modules/auth/ChangePasswordView.vue') },
  { path: '/help', component: () => import('./modules/help/HelpView.vue'), meta: { public: true } },
  {
    path: '/teacher/courses',
    component: () => import('./modules/course/TchCourses.vue'),
    meta: { role: 'teacher' },
  },
  {
    path: '/teacher/courses/:id',
    component: () => import('./pages/TchCourseview.vue'),
    meta: { role: 'teacher' },
  },
  {
    path: '/teacher/assignments/:id',
    component: () => import('./modules/grading/AssignmentSubmissions.vue'),
    meta: { role: 'teacher' },
  },
  {
    path: '/teacher/reviews',
    component: () => import('./modules/grading/ReviewInbox.vue'),
    meta: { role: 'teacher' },
  },
  {
    path: '/student/courses',
    component: () => import('./modules/course/StuCourses.vue'),
    meta: { role: 'student' },
  },
  {
    path: '/student/courses/:id',
    component: () => import('./pages/StuCourseview.vue'),
    meta: { role: 'student' },
  },
  {
    path: '/student/assignments/:id',
    component: () => import('./modules/submission/StudentSubmit.vue'),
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
