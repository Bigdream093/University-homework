const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')

function buildInfo(root = path.resolve(__dirname, '../..'), scope = 'service') {
  const version = JSON.parse(
    fs.readFileSync(
      path.join(
        root,
        scope === 'desktop' ? 'release/deploy/desktop/package.json' : 'source/package.json',
      ),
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
          'release/deploy/desktop/package.json',
          'release/deploy/desktop/package-lock.json',
          'release/deploy/desktop/scripts',
          'release/deploy/desktop/local-browser',
          'release/deploy/desktop/src-tauri/Cargo.toml',
          'release/deploy/desktop/src-tauri/Cargo.lock',
          'release/deploy/desktop/src-tauri/build.rs',
          'release/deploy/desktop/src-tauri/src',
          'release/deploy/desktop/src-tauri/capabilities',
          'release/deploy/desktop/src-tauri/local-pages',
          'release/deploy/desktop/src-tauri/windows',
          'release/deploy/desktop/src-tauri/tauri.conf.json',
          'release/deploy/desktop/src-tauri/icons/course-assistant/icon.ico',
          'release/deploy/desktop/src-tauri/permissions',
          'source/_shared/web/shared/ui/styles/theme.css',
          'source/_app/web/public/course-assistant.svg',
        ]
      : [
          'source/package.json',
          'source/package-lock.json',
          'source/_app/server/package.json',
          'source/_app/web/package.json',
          'source/_app/web/config/vite.config.js',
          'source/_app/web/index.html',
          'source/_app/web/public',
          'release/deploy/nas/from-source/Dockerfile',
          'release/deploy/build-info.cjs',
          'source/_app/test/check-shared-boundary.cjs',
          'source/_app/server/src',
          'source/_app/server/scripts',
          'source/_app/web/src',
          'docs/help',
          ...fs
            .readdirSync(path.join(root, 'source'), { withFileTypes: true })
            .filter((item) => item.isDirectory() && /^(?:00[1-9]-|_shared$)/.test(item.name))
            .flatMap(({ name }) =>
              ['web', 'server'].map((side) => path.posix.join('source', name, side)),
            ),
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
  const root = path.resolve(__dirname, '../..'),
    info = buildInfo(root)
  fs.writeFileSync(
    path.join(root, 'source/_app/server/build-info.json'),
    JSON.stringify(info, null, 2) + '\n',
  )
  console.log(`构建记录：${info.version} ${info.source_sha256}`)
}
module.exports = { buildInfo }
