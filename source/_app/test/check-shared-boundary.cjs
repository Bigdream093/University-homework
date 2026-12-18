const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../../..')
const source = path.join(root, 'source')
const numberedModule = /^00[1-9]-/
const modules = fs
  .readdirSync(source, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && numberedModule.test(entry.name))
  .map((entry) => entry.name)
const imports = /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"]([^'"]+)['"]/g
const violations = []

// Summary reuses the grading workspace and display contract. Grading reuses summary statistics.
const existingModuleImports = {
  '007-summary/server/gradeImport.js': '006-grading/server/gradingService.js',
  '007-summary/web/behaviors/useCourseSummary.js': '006-grading/web/contracts.js',
  '007-summary/web/components/CourseGradeTable.vue':
    '006-grading/web/components/SubmissionThumbnail.vue',
  '007-summary/web/components/CourseSummary.vue': '006-grading/web/components/GradeWorkspace.vue',
  '006-grading/server/gradingApi.js': '007-summary/server/stats.js',
}

function checkFile(file, side) {
  const relative = path.relative(source, file).split(path.sep).join('/')
  const feature = relative.split('/')[0]
  const shared = relative.startsWith('_shared/' + side + '/shared/')
  const opposite = side === 'web' ? 'server' : 'web'
  const contents = fs.readFileSync(file, 'utf8')
  for (const match of contents.matchAll(imports)) {
    const specifier = match[1]
    if (!specifier.startsWith('.')) continue
    const resolved = path.resolve(path.dirname(file), specifier)
    const target = path.relative(source, resolved).split(path.sep).join('/')
    const [targetGroup, targetSide, targetArea] = target.split('/')
    const targetIsModule = numberedModule.test(targetGroup)
    const targetIsPage = targetGroup === '_shared' && targetArea === 'pages'
    const crossesRuntime =
      targetSide === opposite &&
      (targetIsModule || targetGroup === '_app' || targetGroup === '_shared')
    const usesHelp = resolved.startsWith(path.join(root, 'docs', 'help') + path.sep)
    const crossesModule =
      numberedModule.test(feature) &&
      ((targetIsModule && feature !== targetGroup) || targetIsPage) &&
      existingModuleImports[relative] !== target
    if (
      crossesRuntime ||
      (side === 'server' && usesHelp) ||
      crossesModule ||
      (shared && (targetIsModule || targetIsPage))
    ) {
      const line = contents.slice(0, match.index).split('\n').length
      violations.push(path.relative(root, file) + ':' + line + ': ' + specifier)
    }
  }
}

function visit(directory, side) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) visit(file, side)
    else if (/\.(?:[cm]?js|vue|ts|tsx)$/.test(entry.name)) checkFile(file, side)
  }
}

for (const side of ['web', 'server']) {
  for (const module of [...modules, '_shared']) visit(path.join(source, module, side), side)
  visit(path.join(source, '_app', side, 'src'), side)
}
visit(path.join(root, 'docs', 'help'), 'web')

if (violations.length) {
  console.error('源码依赖边界检查失败：\n' + violations.join('\n'))
  process.exitCode = 1
} else {
  console.log('源码依赖边界检查通过')
}
