import fs from 'node:fs'
import path from 'node:path'
import { config } from '../../../../../_app/server/src/config.js'

let currentDay
export function logUpload(event, fields) {
  const time = new Date()
  const day = time.toISOString().slice(0, 10)
  const folder = path.join(config.dataDir, 'logs')
  try {
    if (currentDay !== day) {
      fs.mkdirSync(folder, { recursive: true })
      const cutoff = new Date(time.getTime() - 29 * 86400000).toISOString().slice(0, 10)
      for (const file of fs.readdirSync(folder)) {
        if (/^upload-\d{4}-\d{2}-\d{2}\.jsonl$/.test(file) && file.slice(7, 17) < cutoff)
          fs.unlink(path.join(folder, file), () => {})
      }
      currentDay = day
    }
    fs.appendFile(
      path.join(folder, 'upload-' + day + '.jsonl'),
      JSON.stringify({ time, event, ...fields }) + '\n',
      (err) => {
        if (err) console.warn('上传日志写入失败', err.code)
      },
    )
  } catch (err) {
    console.warn('上传日志目录不可用', err.code)
  }
}
