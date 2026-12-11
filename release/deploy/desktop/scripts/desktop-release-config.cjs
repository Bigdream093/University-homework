const fs = require('node:fs')
const path = require('node:path')

const desktopRoot = path.resolve(__dirname, '..')
const tauriRoot = path.join(desktopRoot, 'src-tauri')
const config = require('../src-tauri/tauri.conf.json')
const defaultServer = fs.readFileSync(path.join(tauriRoot, 'local-pages/server-default.txt'), 'utf8').trim()
const installerName = '课程助手-Setup-' + config.version + '.exe'
const browserName = '课程助手-浏览器版.html'
const themePath = path.resolve(desktopRoot, '../../../source/_shared/web/shared/ui/styles/theme.css')
const brandIconPath = path.resolve(desktopRoot, '../../../source/_app/web/public/course-assistant.svg')

function updateBase(value = process.env.COURSE_ASSISTANT_UPDATE_BASE_URL) {
  const url = new URL(value || 'about:blank')
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw new Error('请通过 COURSE_ASSISTANT_UPDATE_BASE_URL 设置 HTTPS 更新目录')
  return url.href.replace(/\/+$/, '') + '/'
}

module.exports = {
  config, tauriRoot, desktopRoot, defaultServer, installerName, browserName, themePath,
  brandIconPath, updateBase,
}
