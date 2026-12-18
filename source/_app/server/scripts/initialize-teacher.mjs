import bcrypt from 'bcryptjs'
import { config } from '../src/config.js'
import { acquireInstanceLease } from '../src/runtime/instanceLease.js'

const lease = acquireInstanceLease(config.dataDir)
let db
try {
  ;({ db } = await import('../src/database/db.js'))
  const user = db.prepare('SELECT role FROM users WHERE username=?').get('teacher')
  if (user && user.role !== 'teacher') throw new Error('teacher 账号已由其他角色占用')
  if (user) {
    console.log('教师账号已存在，保留原密码')
  } else {
    const hash = await bcrypt.hash('123456', 10)
    db.prepare(
      "INSERT INTO users(username,password_hash,name,role) VALUES('teacher',?,'任课教师','teacher')",
    ).run(hash)
    console.log('教师账号已初始化')
  }
} finally {
  db?.close()
  lease.release()
}
