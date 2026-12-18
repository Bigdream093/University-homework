const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')

const sourceRequire = createRequire(path.resolve(__dirname, '../../source/package.json'))
// The project's ExcelJS dependency already uses JSZip.
const excelRequire = createRequire(sourceRequire.resolve('exceljs'))
const JSZip = excelRequire('jszip')
const scriptName = '重置教师密码.sh'

function newZip() {
  return new JSZip()
}

async function checkNasPackage(buffer) {
  const expected = fs.readFileSync(path.join(__dirname, 'nas/from-source', scriptName))
  const zip = await JSZip.loadAsync(buffer)
  const composeFiles = Object.keys(zip.files).filter(
    (name) => !zip.files[name].dir && /(^|\/)docker-compose\.yml$/.test(name),
  )
  if (!composeFiles.length) throw new Error('NAS ZIP 缺少 docker-compose.yml')
  for (const compose of composeFiles) {
    const folder = compose.slice(0, compose.length - 'docker-compose.yml'.length)
    const script = zip.file(folder + scriptName)
    if (!script) throw new Error(`${compose} 同目录缺少 ${scriptName}`)
    if (!(await script.async('nodebuffer')).equals(expected))
      throw new Error(`${folder + scriptName} 与当前模板不一致`)
  }
  return composeFiles
}

if (require.main === module) {
  ;(async () => {
    const archive = process.argv[2]
    if (!archive) throw new Error('请指定待验收的 NAS ZIP 路径')
    const found = await checkNasPackage(fs.readFileSync(archive))
    console.log(`NAS ZIP 已核对 ${found.length} 个 Compose 目录及教师密码重置脚本。`)
  })().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}

module.exports = { checkNasPackage, newZip }
