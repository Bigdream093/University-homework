const fs = require('node:fs')
const path = require('node:path')
const { desktopRoot, defaultServer, browserName, themePath, brandIconPath } = require('./desktop-release-config.cjs')

function browserEntry() {
  const template = fs.readFileSync(path.join(desktopRoot, 'local-browser/launcher.html'), 'utf8')
  const server = new URL(defaultServer)
  if (server.origin !== defaultServer || !['http:', 'https:'].includes(server.protocol))
    throw new Error('浏览器入口默认地址无效')
  return template
    .replace('__THEME_CSS__', () => fs.readFileSync(themePath, 'utf8'))
    .replaceAll('__BRAND_ICON__', () => encodeURIComponent(fs.readFileSync(brandIconPath, 'utf8')))
    .replace('__DEFAULT_SERVER__', server.origin)
}

if (require.main === module) {
  const destination = process.argv[2]
  if (!destination) throw new Error('用法：npm run prepare:browser -- <交付目录>')
  fs.mkdirSync(destination, { recursive: true })
  fs.writeFileSync(path.join(destination, browserName), browserEntry())
}

module.exports = { browserEntry }
