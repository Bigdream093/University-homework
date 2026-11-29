const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
// Runtime boundaries are checked on both sides; tests may call isolated server code.
const runtimeRoots = ['web/src', 'server/src']
const forbiddenImport =
  /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"]([^'"]*server\/src\/[^'"]*)['"]/g
const violations = []

function checkFile(file) {
  const source = fs.readFileSync(file, 'utf8').replaceAll('\\', '/')
  for (const match of source.matchAll(forbiddenImport)) {
    const line = source.slice(0, match.index).split('\n').length
    violations.push(`${path.relative(root, file)}:${line}: ${match[1]}`)
  }
  const sourceRoot = file.startsWith(path.join(root, 'server/src') + path.sep)
    ? 'server/src'
    : 'web/src'
  const relative = path.relative(path.join(root, sourceRoot), file).replaceAll('\\', '/')
  const feature = relative.match(/^modules\/([^/]+)\//)?.[1]
  const shared = relative.startsWith('shared/')
  if (!feature && !shared) return
  const imports = /\b(?:from\s*|import\s*(?:\(\s*)?)['"]([^'"]+)['"]/g
  for (const match of source.matchAll(imports)) {
    if (!match[1].startsWith('.')) continue
    const target = path
      .relative(path.join(root, sourceRoot), path.resolve(path.dirname(file), match[1]))
      .replaceAll('\\', '/')
    const targetFeature = target.match(/^modules\/([^/]+)\//)?.[1]
    if (
      (feature && ((targetFeature && targetFeature !== feature) || target.startsWith('pages/'))) ||
      (shared && /^(?:modules|pages)\//.test(target))
    ) {
      const line = source.slice(0, match.index).split('\n').length
      violations.push(`${path.relative(root, file)}:${line}: 不允许的模块依赖 ${match[1]}`)
    }
  }
}

function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) visit(file)
    else if (/\.(?:[cm]?js|vue|ts|tsx)$/.test(entry.name)) checkFile(file)
  }
}

for (const directory of runtimeRoots) visit(path.join(root, directory))

if (violations.length) {
  console.error('前后端依赖边界检查失败：禁止前端引用 server/src、业务模块互引和 shared 反向依赖：')
  for (const violation of violations) console.error(`  ${violation}`)
  process.exitCode = 1
} else {
  console.log('前后端依赖边界检查通过。')
}
