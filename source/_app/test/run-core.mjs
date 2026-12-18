import { globSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ids = {
  web: ['01', '02', '03', '05', '07'],
  server: ['01', '03', '04', '05', '06', '07', '08'],
}
const layer = process.argv[2]
if (!Object.hasOwn(ids, layer)) throw new Error('用法：node _app/test/run-core.mjs web|server')
const cwd = fileURLToPath(new URL('../..', import.meta.url))
const candidates = globSync(
  [`{00*,_app}/test/${layer}/**/*.test.js`, `{00*,_shared}/test/${layer}-*.test.js`],
  { cwd },
)
const byCase = new Map()
const files = new Set()

for (const path of candidates) {
  const source = readFileSync(
    new URL('../..' + '/' + path.replaceAll('\\', '/'), import.meta.url),
    'utf8',
  )
  for (const [, id] of source.matchAll(/\[core-(\d{2})\]/g)) {
    if (!ids[layer].includes(id)) throw new Error(`${layer} 包含未约定编号：${id}（${path}）`)
    if (byCase.has(id))
      throw new Error(`${layer} 的核心用例 ${id} 重复：${byCase.get(id)} 和 ${path}`)
    byCase.set(id, path)
    files.add(path)
  }
}

const missing = ids[layer].filter((id) => !byCase.has(id))
if (missing.length) throw new Error(`${layer} 缺少核心用例：${missing.join('、')}`)
const result = spawnSync(process.execPath, ['--test', '--test-name-pattern=^\\[core-', ...files], {
  cwd,
  stdio: 'inherit',
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
