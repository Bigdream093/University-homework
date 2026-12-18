import test, { afterEach } from 'node:test'

import assert from 'node:assert/strict'

import { readFileSync } from 'node:fs'

import * as Vue from 'vue'

import api from '../../../../_shared/web/shared/base/api/apiRequest.js'
import {
  isDesktopWindow,
  replaceWithIdentityPage,
} from '../../../../_shared/web/shared/base/session/identityNavigation.js'

import {
  readSession,
  readToken,
  restoreSession,
  saveSession,
} from '../../../../_shared/web/shared/base/session/userSession.js'

import { mountView as mountComponent, nodes as findNodes, textOf, settle } from './view-harness.js'

const originalGlobals = new Map(
  ['navigator', 'location'].map((name) => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ]),
)

afterEach(() => {
  for (const [name, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete globalThis[name]
  }
})

async function mountView(
  relativePath,
  {
    response = [],
    userAgent = '',
    query = {},
    failure,
    desktopBridge,
    protocol,
    resetStorage,
  } = {},
) {
  const requests = [],
    navigations = [],
    documentNavigations = []
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent } })
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: {
      pathname: '/login',
      assign: (target) => navigations.push(target),
      replace: (target) => documentNavigations.push(target),
    },
  })
  const view = await mountComponent(relativePath.replace(/^(?:\.\.\/)+web\/src\//, ''), {
    desktopBridge,
    protocol,
    resetStorage,
    handler: async (config) => {
      requests.push(config)
      if (failure) {
        const response =
          typeof failure === 'string' ? { status: 401, data: { message: failure } } : failure
        throw { config, response }
      }
      return typeof response === 'function' ? response(config) : response
    },
    dependencies: {
      'vue-router': {
        useRouter: () => ({
          push: (target) => navigations.push(target),
          resolve: (target) => {
            if (typeof target === 'string') return { href: target }
            const query = new URLSearchParams(target.query).toString()
            return { href: target.path + (query ? '?' + query : '') + (target.hash || '') }
          },
        }),
        useRoute: () => ({ query }),
      },
      'useUpload.js': {
        newRequestId: () => 'test-request',
        intentSignature: JSON.stringify,
      },
      'useRefresh.js': { useRefresh: (load) => Vue.onMounted(load) },
    },
  })
  return { ...view, requests, navigations, documentNavigations }
}

async function submitLogin(view) {
  const inputs = findNodes(view.root, 'el-input')
  inputs[0].props['onUpdate:modelValue']('20260001')
  inputs[1].props['onUpdate:modelValue']('123456')
  await Vue.nextTick()
  await findNodes(view.root, 'el-form')[0].props.onSubmit({ preventDefault() {} })
  await settle()
}

const course = {
  id: 7,
  name: '规划设计',
  code: 'PLAN',
  status: 'active',
  semester: '2026 秋季',
  student_count: 2,
  assignment_count: 3,
  latest_assignment_id: 9,
  latest_assignment_title: '最近截止作业',
  latest_work_mode: 'group',
  latest_expected_count: 25,
  latest_unsubmitted_count: 23,
  pending_review_count: 3,
}

function loadRouteGuard() {
  let guard
  const source = readFileSync(new URL('../../../web/src/page-routes.js', import.meta.url), 'utf8')
    .replace(/^import\s+[\s\S]*?\s+from\s+['"][^'"]+['"][ \t]*\r?$/gm, '')
    .replace('export default router', 'return router')
  new Function(
    'createRouter',
    'createWebHistory',
    'LoginView',
    'readSession',
    'isDesktopWindow',
    'replaceWithIdentityPage',
    source,
  )(
    () => ({
      beforeEach: (callback) => {
        guard = callback
      },
      resolve: (target) => {
        const query = new URLSearchParams(target.query).toString()
        return { href: target.path + (query ? '?' + query : '') + (target.hash || '') }
      },
    }),
    () => ({}),
    {},
    readSession,
    isDesktopWindow,
    replaceWithIdentityPage,
  )
  return guard
}

const guardCases = [
  { name: '匿名可访问登录页', user: null, path: '/login', meta: { public: true }, expected: true },
  {
    name: '匿名访问受保护页返回登录',
    user: null,
    path: '/student/courses',
    meta: { id: 2, role: 'student' },
    expected: { path: '/login', query: { redirect: '/student/courses' } },
  },
  {
    name: '学生禁止进入教师页',
    user: { id: 2, role: 'student' },
    path: '/teacher/courses',
    meta: { id: 2, role: 'teacher' },
    expected: '/student/courses',
  },
  {
    name: '教师禁止进入学生页',
    user: { id: 2, role: 'teacher' },
    path: '/student/courses',
    meta: { id: 2, role: 'student' },
    expected: '/teacher/courses',
  },
  {
    name: '已登录学生可主动改密',
    user: { id: 2, role: 'student' },
    path: '/password',
    meta: {},
    expected: undefined,
  },
  {
    name: '已有学生会话可访问课程',
    user: { id: 2, role: 'student' },
    path: '/student/courses',
    meta: { id: 2, role: 'student' },
    expected: undefined,
  },
]

export {
  test,
  afterEach,
  assert,
  readFileSync,
  Vue,
  api,
  readSession,
  readToken,
  restoreSession,
  saveSession,
  mountComponent,
  findNodes,
  textOf,
  settle,
  originalGlobals,
  mountView,
  submitLogin,
  course,
  loadRouteGuard,
  guardCases,
}
