const fs = require('node:fs')
const path = require('node:path')
const { desktopRoot, browserName } = require('./desktop-release-config.cjs')

function browserEntry() {
  return fs.readFileSync(path.join(desktopRoot, 'local-browser/launcher.html'), 'utf8')
}

if (require.main === module) {
  const destination = process.argv[2]
  if (!destination) throw new Error('用法：npm run prepare:browser -- <交付目录>')
  fs.mkdirSync(destination, { recursive: true })
  fs.writeFileSync(path.join(destination, browserName), browserEntry())
}

module.exports = { browserEntry }
