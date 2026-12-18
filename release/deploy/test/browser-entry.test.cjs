const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const { browserEntry } = require('../desktop/scripts/prepare-browser-release.cjs')
const {
  config,
  tauriRoot,
  defaultServer,
  updateBase,
} = require('../desktop/scripts/desktop-release-config.cjs')

test('独立 HTML 在同一页直接跳转到固定地址，不渲染连接界面', () => {
  const html = browserEntry()
  assert.match(html, /<meta http-equiv="refresh" content="0;url=http:\/\/nas\.local:12345"\s*\/>/)
  assert.equal((html.match(/http-equiv="refresh"/g) || []).length, 1)
  assert.match(html, /<body>\s*<\/body>/)
  assert.doesNotMatch(html, /<script|<form|<input|<button|target=|localStorage|sessionStorage|window\.|__DEFAULT_SERVER__/i)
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

test('Windows 设置页从相对目录打包，升级时清除旧的开始菜单设置快捷方式', () => {
  const { buildOverride } = require('../desktop/scripts/build-windows.cjs')
  const pages = path.join(tauriRoot, 'target', 'fixture', 'local-pages')
  for (const mode of ['local', 'signed']) {
    assert.equal(buildOverride({ mode }, pages).build.frontendDist, 'target/fixture/local-pages')
  }
  const hooks = fs.readFileSync(path.join(tauriRoot, config.bundle.windows.nsis.installerHooks), 'utf8')
  assert.doesNotMatch(hooks, /CreateShortCut.*课程助手连接设置/i)
  assert.match(hooks, /NSIS_HOOK_POSTINSTALL\s+Delete .*课程助手连接设置\.lnk/)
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
