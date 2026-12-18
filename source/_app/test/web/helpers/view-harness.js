import assert from 'node:assert/strict'
import { afterEach } from 'node:test'
import { readFileSync } from 'node:fs'
import * as Vue from 'vue'
import { parse, compileScript } from 'vue/compiler-sfc'
import api, { clientPolicy } from '../../../../_shared/web/shared/base/api/apiRequest.js'
import { clientPolicy as serverPolicy } from '../../../../_shared/server/shared/base/limits.js'
import { questionDefinitionError } from '../../../../_shared/server/shared/business/submissions/requiredAnswers.js'
import {
  assignmentView,
  submissionView,
} from '../../../../_shared/server/shared/business/responseViews.js'
import { resubmissionRule } from '../../../../_shared/server/shared/business/submissions/submitPermissions.js'
import {
  previewGradeSettings,
  computeScores,
} from '../../../../_shared/server/shared/business/gradeRules.js'
import { restoreSession } from '../../../../_shared/web/shared/base/session/userSession.js'

Object.assign(clientPolicy, serverPolicy)

const renderer = Vue.createRenderer({
  createElement: (tag) => ({ tag, props: {}, style: {}, children: [] }),
  createText: (text) => ({ text }),
  createComment: (text) => ({ text }),
  setText: (node, text) => {
    node.text = text
  },
  setElementText: (node, text) => {
    node.text = text
    node.children = []
  },
  patchProp: (node, key, previous, value) => {
    node.props[key] = value
  },
  insert(node, parent, anchor = null) {
    if (node.parent) {
      node.parent.children.splice(node.parent.children.indexOf(node), 1)
    }
    node.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    if (index < 0) parent.children.push(node)
    else parent.children.splice(index, 0, node)
  },
  remove(node) {
    if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1)
  },
  parentNode: (node) => node.parent,
  nextSibling: (node) => node.parent?.children[node.parent.children.indexOf(node) + 1],
})

const disposers = []
afterEach(() => {
  for (const dispose of disposers.splice(0).reverse()) dispose()
})
export const nodes = (root, tag) =>
  [root, ...(root.children || []).flatMap((child) => nodes(child))].filter(
    (n) => !tag || n.tag === tag,
  )
export const textOf = (root) => (root.text || '') + (root.children || []).map(textOf).join('')
export async function settle() {
  await new Promise((resolve) => setImmediate(resolve))
  await Vue.nextTick()
}
export function button(view, label) {
  const found = nodes(view.root, 'el-button').filter((n) => textOf(n).trim() === label)
  assert.equal(found.length, 1, '按钮必须唯一：' + label)
  return found[0]
}
export async function click(node) {
  assert.ok(node && !node.props.disabled && !node.props.loading, '操作必须可用')
  await node.props.onClick({ key: '', preventDefault() {}, stopPropagation() {} })
  await settle()
}
export async function input(node, value) {
  assert.ok(node && !node.props.disabled, '输入必须可用')
  node.props['onUpdate:modelValue'](value)
  await settle()
}
export function storage() {
  const data = new Map()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
    values: () => [...data.values()],
  }
}
function stub(tag) {
  return {
    inheritAttrs: false,
    setup:
      (_, { attrs, slots }) =>
      () =>
        Vue.h(
          tag,
          { ...attrs, ...('model-value' in attrs ? { modelValue: attrs['model-value'] } : {}) },
          [slots.default?.(), slots.footer?.(), slots.suffix?.()],
        ),
  }
}
export async function mountView(
  relative,
  {
    props = {},
    route = { params: { id: '1' }, query: {} },
    handler,
    response = [],
    failure,
    dependencies = {},
    desktopBridge,
    protocol,
    nativeDownloads,
    resetStorage = true,
    confirm = async () => {},
    prompt = async () => ({ value: '88' }),
    alert = async () => {},
  } = {},
) {
  const messages = [],
    requests = [],
    errors = [],
    navigations = [],
    downloads = []
  const originals = new Map()
  const globals = {
    window: {
      kexuDesktop: desktopBridge,
      ...(protocol ? { location: { protocol } } : {}),
      mohenDesktop: nativeDownloads,
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {},
      setInterval: () => 1,
      clearInterval() {},
      setTimeout,
      clearTimeout,
    },
    document: {
      hidden: false,
      addEventListener() {},
      removeEventListener() {},
      body: { appendChild() {} },
      createElement() {
        return {
          click() {
            downloads.push([this.href, this.download])
          },
          remove() {},
        }
      },
    },
  }
  if (resetStorage) {
    globals.localStorage = storage()
    globals.sessionStorage = storage()
  }
  for (const [key, value] of Object.entries(globals)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, value })
  }
  if (resetStorage) restoreSession()
  let summaryFixture
  const originalAdapter = api.defaults.adapter
  if (handler || failure || response !== undefined)
    api.defaults.adapter = async (config) => {
      const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data
      requests.push({ method: config.method, url: config.url, params: config.params || {}, body })
      if (failure) {
        const error = Object.assign(new Error(failure), {
          config,
          response: { status: 500, data: { message: failure }, headers: {}, config },
        })
        throw error
      }
      let data
      if (config.url.endsWith('/grade') && summaryFixture) {
        for (const student of summaryFixture.students)
          for (const cell of Object.values(student.cells))
            if (cell?.id === body.id) {
              cell.score = body.score
              cell.status = 'graded'
            }
      }
      if (config.url.endsWith('/grade-preview') && summaryFixture) {
        const preview = previewGradeSettings(summaryFixture.assignments, body)
        data = {
          ...preview,
          students: summaryFixture.students.map((s) => ({
            id: s.id,
            scores: computeScores(s.cells, preview.assignments, preview.config),
          })),
        }
      } else if (config.url.endsWith('/required-questions/validate')) {
        const error = questionDefinitionError(
          JSON.stringify({ kind: 'required-questions', version: 1, questions: body.questions }),
        )
        if (error) throw new Error(error)
        data = { questions: body.questions }
      } else if (config.url.endsWith('/answer-view')) {
        const parsed = JSON.parse(body.content || '{}')
        data = { answer_values: parsed.answers || {} }
      } else if (config.url.endsWith('/submission-check')) data = { ok: true }
      else data = handler ? await handler(config, body) : response
      if (config.url.endsWith('/summary') && Array.isArray(data?.students)) summaryFixture = data
      if (config.url.endsWith('/student-page') && data?.assignment && data?.context) {
        data = {
          ...data,
          assignment: assignmentView(data.assignment),
          submission: data.submission ? submissionView(data.submission) : data.submission,
          context: {
            ...data.context,
            can_submit: Boolean(
              data.context.can_submit && !resubmissionRule(data.submission, data.assignment).error,
            ),
          },
        }
      } else if (/\/(?:history|submissions)$/.test(config.url) && Array.isArray(data)) {
        data = data.map((row) => submissionView(row))
      } else if (/\/assignments\/\d+\/submissions$/.test(config.url) && Array.isArray(data?.rows)) {
        data = { ...data, rows: data.rows.map((row) => submissionView(row)) }
      } else if (/\/assignments\/\d+$/.test(config.url) && data && typeof data === 'object') {
        data = assignmentView(data)
      }
      return { data, status: 200, statusText: 'OK', headers: {}, config }
    }
  const filename = new URL('../../../../../' + relative, import.meta.url)
  const source = readFileSync(filename, 'utf8')
  const deps = {
    vue: Vue,
    'vue-router': {
      useRoute: () => Vue.reactive(route),
      useRouter: () => ({ push: (target) => navigations.push(target) }),
      onBeforeRouteLeave: () => {},
      onBeforeRouteUpdate: () => {},
    },
    'element-plus': {
      ElMessage: Object.fromEntries(
        ['success', 'warning', 'error', 'info'].map((level) => [
          level,
          (text) => messages.push({ level, text }),
        ]),
      ),
      ElMessageBox: { confirm, prompt, alert },
    },
    ...dependencies,
  }
  // Compile extracted feature components and composables with the same host mocks.
  // Existing unrelated widgets stay stubbed so these remain focused interaction tests.
  const features =
    /^(GroupSnapshot|GroupCard|GroupMemberList|CourseAssignmentForm|CourseAssignmentsPanel|CourseStuManage|CourseGradeTable|CourseGradeSettings|CourseGradeImport|GradeWorkspace|SubmissionTable|RequiredAnswerContent|StudentSubmissionEditor|StudentSubmissionStatus|StudentSubmissionReceipt|LoadErrorRetry)\.vue$/
  const modules =
    /^(useCourseSummary|useGradeImport|useGradeSettings|useSummaryPreviews|useSummaryWorkspace|useSubmissionList|useAssignmentDownloads|useDownload|useAsyncList|useSubmitGuard|useSubmitDraft|useSubmitPolicy|useSubmitFlow|useSubmitPage|useServerClock)\.js$/
  const sources = [source]
  const cache = new Map()
  async function compileFile(url, isVue) {
    if (cache.has(url.href)) return cache.get(url.href)
    const text = readFileSync(url, 'utf8')
    let code = text
    let exports = []
    if (isVue) {
      sources.push(text)
      const parsed = parse(text).descriptor
      code = compileScript(parsed, {
        id: url.href,
        inlineTemplate: true,
        templateOptions: { compilerOptions: { hoistStatic: false } },
        genDefaultAs: 'component',
      }).content
    } else {
      exports = [...code.matchAll(/export (?:async )?function (\w+)/g)].map((match) => match[1])
      code = code.replace(/export (?=(?:async )?function)/g, '')
    }
    const localDeps = { ...deps }
    for (const [, specifier] of code.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      if (specifier in localDeps) continue
      const name = specifier.split('/').at(-1)
      if (name in localDeps) {
        localDeps[specifier] = localDeps[name]
        continue
      }
      if (specifier.endsWith('.vue'))
        localDeps[specifier] = features.test(name)
          ? { default: await compileFile(new URL(specifier, url), true) }
          : { default: stub(name.replace('.vue', '')) }
      else if (modules.test(name))
        localDeps[specifier] = await compileFile(new URL(specifier, url), false)
      else localDeps[specifier] = await import(new URL(specifier, url))
    }
    for (const [, specifier] of code.matchAll(/import\(\s*['"]([^'"]+\.vue)['"]\s*\)/g)) {
      const name = specifier.split('/').at(-1)
      localDeps[specifier] ??= localDeps[name] ?? {
        default: features.test(name)
          ? await compileFile(new URL(specifier, url), true)
          : stub(name.replace('.vue', '')),
      }
    }
    const executable = code.replace(
      /import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?/g,
      (_, bindings, specifier) => {
        assert.ok(specifier in localDeps, 'Missing dependency ' + specifier)
        const namedStart = bindings.indexOf('{'),
          declarations = []
        if (namedStart !== 0)
          declarations.push(
            'const ' +
              bindings.split(',')[0].trim() +
              ' = deps[' +
              JSON.stringify(specifier) +
              '].default',
          )
        if (namedStart >= 0)
          declarations.push(
            'const ' +
              bindings.slice(namedStart).replace(/\bas\b/g, ':') +
              ' = deps[' +
              JSON.stringify(specifier) +
              ']',
          )
        return declarations.join(';\n') + ';'
      },
    )
    const mockedDynamicImports = executable.replace(
      /import\(\s*(['"])([^'"]+\.vue)\1\s*\)/g,
      (_, quote, specifier) =>
        'Promise.resolve({ __esModule: true, ...deps[' + JSON.stringify(specifier) + '] })',
    )
    const result = new Function(
      'deps',
      mockedDynamicImports + '\nreturn ' + (isVue ? 'component' : '{' + exports.join(',') + '}'),
    )(localDeps)
    cache.set(url.href, result)
    return result
  }
  const component = await compileFile(filename, true)
  const app = renderer.createApp(component, props)
  app.config.errorHandler = (error) => errors.push(error)
  app.config.warnHandler = () => {}
  app.directive('loading', {})
  for (const tag of new Set(sources.join('\n').match(/el-[a-z-]+/g) || []))
    if (!['el-dialog', 'el-table', 'el-table-column'].includes(tag)) app.component(tag, stub(tag))
  app.component('router-link', {
    inheritAttrs: false,
    setup: (_, { attrs, slots }) => {
      const router = deps['vue-router'].useRouter()
      return () =>
        Vue.h('router-link', attrs, [slots.default?.({ navigate: () => router.push(attrs.to) })])
    },
  })
  app.component('el-dialog', {
    inheritAttrs: false,
    setup:
      (_, { attrs, slots }) =>
      () =>
        (attrs.modelValue ?? attrs['model-value'])
          ? Vue.h('el-dialog', attrs, [slots.default?.(), slots.footer?.()])
          : null,
  })
  app.component('el-table', {
    inheritAttrs: false,
    setup: (_, { attrs, slots }) => {
      Vue.provide('tableRows', () => attrs.data || [])
      return () =>
        Vue.h('el-table', attrs, [
          slots.default?.(),
          !(attrs.data || []).length ? slots.empty?.() : null,
        ])
    },
  })
  app.component('el-table-column', {
    inheritAttrs: false,
    setup: (_, { attrs, slots }) => {
      const rows = Vue.inject('tableRows')
      return () =>
        Vue.h('el-table-column', attrs, [
          slots.header?.(),
          ...rows().map((row, $index) =>
            Vue.h(
              'cell',
              { rowId: row.id },
              slots.default ? slots.default({ row, $index }) : String(row[attrs.prop] ?? ''),
            ),
          ),
        ])
    },
  })
  const root = { children: [] }
  let disposed = false
  const dispose = () => {
    if (disposed) return
    disposed = true
    app.unmount()
    api.defaults.adapter = originalAdapter
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
    assert.deepEqual(
      errors.map((e) => e.message),
      [],
      '组件运行时不得报错',
    )
  }
  disposers.push(dispose)
  app.mount(root)
  await settle()
  assert.deepEqual(
    errors.map((e) => e.message),
    [],
  )
  return { root, messages, requests, errors, navigations, downloads, dispose }
}

export async function waitFor(predicate, label = '页面加载', timeout = 5000) {
  const deadline = Date.now() + timeout
  while (!predicate()) {
    assert.ok(Date.now() < deadline, label + '超时')
    await new Promise((resolve) => setTimeout(resolve, 10))
    await Vue.nextTick()
  }
}
