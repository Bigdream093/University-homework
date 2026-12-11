import bcrypt from 'bcryptjs'
import { config } from '../src/config.js'
import { acquireInstanceLease } from '../src/runtime/instanceLease.js'

const password = process.env.BOOTSTRAP_TEACHER_PASSWORD
if (!password || password.length < 12 || bcrypt.truncates(password))
  throw new Error('请设置至少12字符且不超过72字节的 BOOTSTRAP_TEACHER_PASSWORD')
delete process.env.BOOTSTRAP_TEACHER_PASSWORD
const lease = acquireInstanceLease(config.dataDir)
let db
try {
  ;({ db } = await import('../src/database/db.js'))
  const user = db.prepare('SELECT * FROM users WHERE username=?').get('teacher')
  if (user && (user.role !== 'teacher' || !(await bcrypt.compare('123456', user.password_hash))))
    throw new Error('teacher 账号已有正式凭据或由其他角色占用，初始化已停止')
  const hash = await bcrypt.hash(password, 10)
  if (user)
    db.prepare(
      'UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=?',
    ).run(hash, user.id)
  else
    db.prepare(
      "INSERT INTO users(username,password_hash,name,role) VALUES('teacher',?,'任课教师','teacher')",
    ).run(hash)
  console.log('教师账号已初始化')
} finally {
  db?.close()
  lease.release()
}
