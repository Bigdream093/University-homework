const assert = require('node:assert/strict')
const fs = require('node:fs')
const test = require('node:test')
const { runInNewContext } = require('node:vm')
const { browserEntry } = require('../desktop/scripts/prepare-browser-release.cjs')
const {
  config,
  defaultServer,
  themePath,
  brandIconPath,
  updateBase,
} = require('../desktop/scripts/desktop-release-config.cjs')

test('browser entry opens the configured server and supports reset without local storage', () => {
  const html = browserEntry()
  assert.match(html, /value="http:\/\/nas\.local:12345"/)
  assert.ok(html.includes(fs.readFileSync(themePath, 'utf8')))
  assert.ok(html.includes('data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(brandIconPath, 'utf8'))))
  assert.doesNotMatch(html, /__(?:THEME_CSS|BRAND_ICON|DEFAULT_SERVER)__/)
  const listeners = {}
  const input = { value: defaultServer, defaultValue: defaultServer }
  const error = {}
  const action = (name) => ({ addEventListener: (_, callback) => (listeners[name] = callback) })
  const nodes = { '#server': input, '#error': error, '#restore': action('restore'), form: action('open') }
  const navigations = []
  runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1], {
    URL,
    document: { querySelector: (selector) => nodes[selector] },
    location: { assign: (url) => navigations.push(url) },
    get localStorage() {
      throw new Error('storage blocked')
    },
  })
  const submit = () => listeners.open({ preventDefault() {} })
  submit()
  input.value = 'https://other.example/'
  submit()
  input.value = 'https://other.example/teacher/courses'
  submit()
  assert.ok(error.textContent)
  listeners.restore()
  submit()
  assert.deepEqual(navigations, [defaultServer, 'https://other.example', defaultServer])
})

test('Windows updater configuration is independent of the HTTP business address', () => {
  assert.equal(config.identifier, 'com.kexu.courseassistant')
  assert.equal(config.productName, '课程助手')
  assert.deepEqual(config.bundle.targets, ['nsis'])
  assert.equal(config.plugins.updater.dangerousInsecureTransportProtocol, undefined)
  assert.equal(updateBase('https://updates.example/course-assistant/win-x64'), 'https://updates.example/course-assistant/win-x64/')
  assert.throws(() => updateBase(defaultServer), /HTTPS/)
  assert.throws(() => updateBase('https://staff:pass@updates.example/'), /HTTPS/)
})

test('本地 Windows 安装验证无需签名配置，正式包仍须启用签名和 HTTPS', () => {
  const { buildPlan, buildOverride } = require('../desktop/scripts/build-windows.cjs')
  const local = buildPlan([], {})
  assert.deepEqual(buildOverride(local, 'local-pages'), {
    build: { frontendDist: 'local-pages' },
    bundle: { createUpdaterArtifacts: false },
    plugins: { updater: { endpoints: [] } },
  })

  const args = ['--release', 'delivery/windows']
  const update = { COURSE_ASSISTANT_UPDATE_BASE_URL: 'https://updates.example/course-assistant/' }
  assert.throws(() => buildPlan(args, {}), /HTTPS/)
  assert.throws(() => buildPlan(args, update), /TAURI_SIGNING_PRIVATE_KEY/)
  const signed = buildPlan(args, { ...update, TAURI_SIGNING_PRIVATE_KEY: 'fixture' })
  const override = buildOverride(signed, 'local-pages')
  assert.equal(override.bundle.createUpdaterArtifacts, true)
  assert.deepEqual(override.plugins.updater.endpoints, [
    'https://updates.example/course-assistant/latest.json',
  ])
})
