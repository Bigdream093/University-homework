const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { config, tauriRoot, desktopRoot, themePath, updateBase } = require('./desktop-release-config.cjs')
const { prepareRelease } = require('./prepare-tauri-release.cjs')

const target = 'x86_64-pc-windows-msvc'

function buildPlan(args, env) {
  if (!args.length) return { mode: 'local', endpoint: null }
  if (args.length !== 2 || args[0] !== '--release')
    throw new Error('用法：node build-windows.cjs [--release <新交付目录>]')
  const base = updateBase(env.COURSE_ASSISTANT_UPDATE_BASE_URL ?? '')
  if (!env.TAURI_SIGNING_PRIVATE_KEY?.trim())
    throw new Error('签名更新需要 TAURI_SIGNING_PRIVATE_KEY')
  return {
    mode: 'signed',
    base,
    endpoint: new URL('latest.json', base).href,
    destination: path.resolve(args[1]),
  }
}

function buildOverride(plan, localPages) {
  // Tauri parses a Windows drive prefix as a URL scheme, breaking setup.html.
  const relative = path.isAbsolute(localPages) ? path.relative(tauriRoot, localPages) : localPages
  if (path.win32.isAbsolute(relative)) throw new Error('本地页面必须使用相对路径')
  return {
    build: { frontendDist: relative.split(path.sep).join('/') },
    bundle: { createUpdaterArtifacts: plan.mode === 'signed' },
    plugins: { updater: { endpoints: plan.endpoint ? [plan.endpoint] : [] } },
  }
}

function buildWindows(args) {
  const plan = buildPlan(args, process.env)
  if (plan.destination && fs.existsSync(plan.destination))
    throw new Error('请选择尚不存在的交付目录')
  const cli = path.join(desktopRoot, 'node_modules/@tauri-apps/cli/tauri.js')
  if (!fs.existsSync(cli))
    throw new Error('缺少 Tauri CLI，请在 Windows 构建机运行 npm ci --prefix release/deploy/desktop')
  for (const asset of [...config.bundle.icon, 'local-pages/course-assistant.png']) {
    if (!fs.existsSync(path.join(tauriRoot, asset))) throw new Error('缺少课程助手图标：' + asset)
  }

  const cargoTarget = path.join(tauriRoot, 'target', plan.mode)
  const bundleDir = path.join(cargoTarget, target, 'release', 'bundle', 'nsis')
  fs.mkdirSync(cargoTarget, { recursive: true })
  const temporary = fs.mkdtempSync(path.join(cargoTarget, 'course-assistant-tauri-'))
  try {
    const localPages = path.join(temporary, 'local-pages')
    fs.cpSync(path.join(tauriRoot, 'local-pages'), localPages, { recursive: true })
    fs.copyFileSync(themePath, path.join(localPages, 'theme.css'))
    const override = path.join(temporary, 'build.json')
    fs.writeFileSync(override, JSON.stringify(buildOverride(plan, localPages)))
    const result = spawnSync(
      process.execPath,
      [cli, 'build', '--target', target, '--config', override],
      {
        cwd: desktopRoot,
        env: { ...process.env, CARGO_TARGET_DIR: cargoTarget },
        stdio: 'inherit',
      },
    )
    if (result.error) throw result.error
    if (result.status !== 0) return result.status ?? 1

    if (plan.mode === 'signed') {
      const installers = fs.readdirSync(bundleDir).filter(
        (name) => name.endsWith('-setup.exe') && name.includes('_' + config.version + '_'),
      )
      if (installers.length !== 1) throw new Error('无法唯一确定当前版本的 Windows 安装包')
      prepareRelease(path.join(bundleDir, installers[0]), plan.destination, plan.base)
      console.log('签名交付目录：' + plan.destination)
    } else {
      console.log('本地安装测试目录：' + bundleDir)
    }
    return 0
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true })
  }
}

if (require.main === module) {
  try {
    process.exitCode = buildWindows(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

module.exports = { buildPlan, buildOverride }
