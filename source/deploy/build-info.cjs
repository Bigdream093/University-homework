const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')

function buildInfo(root = path.resolve(__dirname, '..'), scope = 'service') {
  const version = JSON.parse(
    fs.readFileSync(
      path.join(root, scope === 'desktop' ? 'deploy/desktop/package.json' : 'package.json'),
      'utf8',
    ),
  ).version
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version))
    throw new Error('项目版本号无效')
  const files = []
  function collect(relative) {
    const full = path.join(root, relative)
    if (!fs.existsSync(full)) return
    const stat = fs.lstatSync(full)
    if (stat.isSymbolicLink()) throw new Error(`源码不能包含符号链接：${relative}`)
    if (stat.isDirectory())
      for (const item of fs.readdirSync(full).sort()) collect(path.posix.join(relative, item))
    else if (stat.isFile()) files.push(relative)
  }
  const inputs =
    scope === 'desktop'
      ? [
          'deploy/desktop/package.json',
          'deploy/desktop/package-lock.json',
          'deploy/desktop/scripts',
          'deploy/desktop/src-tauri/Cargo.toml',
          'deploy/desktop/src-tauri/Cargo.lock',
          'deploy/desktop/src-tauri/build.rs',
          'deploy/desktop/src-tauri/src',
          'deploy/desktop/src-tauri/capabilities',
          'deploy/desktop/src-tauri/local-pages',
          'deploy/desktop/src-tauri/tauri.conf.json',
          'deploy/desktop/src-tauri/tauri.teacher.conf.json',
          'deploy/desktop/src-tauri/tauri.student.conf.json',
          'deploy/desktop/src-tauri/icons/teacher/icon.ico',
          'deploy/desktop/src-tauri/icons/student/icon.ico',
          'deploy/desktop/icon-sources',
        ]
      : [
          'package.json',
          'package-lock.json',
          'server/package.json',
          'web/package.json',
          'web/config/vite.config.js',
          'web/index.html',
          'web/public',
          'deploy/nas/from-source/Dockerfile',
          'deploy/build-info.cjs',
          'test/check-shared-boundary.cjs',
          'server/src',
          'web/src',
        ]
  for (const item of inputs) collect(item)
  const hash = createHash('sha256')
  for (const relative of files.sort()) {
    const bytes = fs.readFileSync(path.join(root, relative))
    hash
      .update(JSON.stringify([relative, bytes.length]))
      .update('\0')
      .update(bytes)
  }
  return {
    version,
    scope,
    source_sha256: hash.digest('hex'),
    source_files: files.length,
    built_at: new Date().toISOString(),
  }
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..'),
    info = buildInfo(root)
  fs.writeFileSync(path.join(root, 'server/build-info.json'), JSON.stringify(info, null, 2) + '\n')
  console.log(`构建记录：${info.version} ${info.source_sha256}`)
}
module.exports = { buildInfo }
