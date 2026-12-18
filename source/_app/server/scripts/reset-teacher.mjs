import path from 'node:path'
import bcrypt from 'bcryptjs'
import Database from 'better-sqlite3'
import { config } from '../src/config.js'

const db = new Database(path.join(config.dataDir, 'homework.sqlite'), { fileMustExist: true })
try {
  const hash = await bcrypt.hash('123456', 10)
  const result = db
    .prepare(
      "UPDATE users SET password_hash=?, auth_version=auth_version+1 WHERE username='teacher' AND role='teacher'",
    )
    .run(hash)
  if (result.changes !== 1) throw new Error('未找到教师账号 teacher，未重置密码')
  console.log('教师账号 teacher 的密码已重置为 123456')
} finally {
  db.close()
}
