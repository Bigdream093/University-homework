import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { reactive } from 'vue'
import { mountView, nodes, textOf, settle, waitFor } from './helpers/view-harness.js'

const server = await createServer({
  configFile: fileURLToPath(new URL('../../web/config/vite.config.js', import.meta.url)),
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true, include: [] },
})
after(() => server.close())
const { loadHelpChapters } = await server.ssrLoadModule('/src/modules/help/manual.js')

test('frontend Markdown preserves role-specific login help and all workflow chapters', async () => {
  for (const role of ['student', 'teacher']) {
    const login = await loadHelpChapters({ role, login: true })
    assert.deepEqual(
      login.map((chapter) => chapter.id),
      [role + '-login'],
    )
    assert.equal(login[0].body.match(/^\d+\. /gm).length, 4)
  }
  const student = await loadHelpChapters({ role: 'student' })
  assert.deepEqual(
    student.map((chapter) => chapter.id),
    ['student-submit', 'student-notice', 'student-material'],
  )
  assert.ok(student.every((chapter) => chapter.format === 'student-manual'))
  assert.match(student[0].body, /不占自行重交额度/)
  assert.match(student[1].body, /成功打开通知全文/)
  assert.match(student[2].body, /教师设置的顺序/)
  assert.ok(student[0].aliases.includes('student-extension'))
  const teacher = await loadHelpChapters({ role: 'teacher' })
  assert.equal(teacher.length, 7)
  assert.equal(teacher.at(-1).nav_title, '更新与部署')
  assert.match(teacher.at(-1).body, /TAR 镜像文件/)
})

function helpDependencies(route, user = null, loader = loadHelpChapters) {
  return {
    'manual.js': { loadHelpChapters: loader },
    'userSession.js': { readSession: () => (user ? { user } : null) },
    'vue-router': {
      useRoute: () => route,
      useRouter: () => ({
        replace: (target) => Object.assign(route, target),
        push: () => {},
      }),
    },
  }
}

test('help renders and switches login roles without making an API request', async () => {
  const route = reactive({ query: { scope: 'login' }, hash: '' })
  const view = await mountView('modules/help/HelpView.vue', {
    route,
    handler: () => {
      throw new Error('Help must not request the backend')
    },
    dependencies: helpDependencies(route, { role: 'teacher' }),
  })
  await waitFor(() => nodes(view.root, 'article').length === 1)
  assert.equal(nodes(view.root, 'article')[0].props.id, 'student-login')
  assert.equal(nodes(view.root, 'nav').length, 0)
  assert.match(textOf(view.root), /忘记密码/)
  route.query.role = 'teacher'
  await waitFor(() => nodes(view.root, 'article')[0]?.props.id === 'teacher-login')
  assert.match(textOf(view.root), /使用教师账号和密码登录/)
  assert.equal(view.requests.length, 0)
})

test('authenticated help preserves old links and chapter navigation without the backend', async () => {
  const route = reactive({ query: {}, hash: '#student-extension' })
  const view = await mountView('modules/help/HelpView.vue', {
    route,
    dependencies: helpDependencies(route, { role: 'student' }),
  })
  await waitFor(() => nodes(view.root, 'article').length === 1)
  assert.equal(nodes(view.root, 'article')[0].props.id, 'student-submit')
  assert.equal(nodes(view.root, 'a').length, 3)
  const notice = nodes(view.root, 'a').find((node) => textOf(node) === '通知')
  await notice.props.onClick({ preventDefault() {} })
  await settle()
  assert.equal(route.hash, '#student-notice')
  assert.equal(nodes(view.root, 'article')[0].props.id, 'student-notice')
  assert.equal(view.requests.length, 0)
})

test('a delayed chapter load cannot overwrite a newer selected login role', async () => {
  const route = reactive({ query: { scope: 'login' }, hash: '' })
  let resolveStudent
  const loader = ({ role, ...options }) =>
    role === 'student'
      ? new Promise((resolve) => {
          resolveStudent = resolve
        })
      : loadHelpChapters({ role, ...options })
  const view = await mountView('modules/help/HelpView.vue', {
    route,
    dependencies: helpDependencies(route, null, loader),
  })
  route.query.role = 'teacher'
  await waitFor(() => nodes(view.root, 'article')[0]?.props.id === 'teacher-login')
  resolveStudent(await loadHelpChapters({ role: 'student', login: true }))
  await settle()
  assert.equal(nodes(view.root, 'article')[0].props.id, 'teacher-login')
  assert.equal(view.requests.length, 0)
})
