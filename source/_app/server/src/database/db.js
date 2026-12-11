import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import { config } from '../config.js'
import { migrate } from './migrations.js'

fs.mkdirSync(config.dataDir, { recursive: true })
export const db = new Database(path.join(config.dataDir, 'homework.sqlite'))
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

migrate(db)

if (
  process.env.NODE_ENV !== 'production' &&
  !db.prepare('SELECT 1 FROM users WHERE username=?').get('teacher')
)
  db.prepare(
    "INSERT OR IGNORE INTO users (username,password_hash,name,role,created_at) VALUES (?,?,?,?,datetime('now','+08:00'))",
  ).run('teacher', bcrypt.hashSync('123456', 10), '任课教师', 'teacher')
