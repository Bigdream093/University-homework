import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-browser-preview-'))
process.env.NODE_ENV = 'test'
process.env.TZ = 'Asia/Shanghai'
process.env.JWT_SECRET = 'temporary-preview-only'
process.env.DATA_DIR = directory
process.env.UPLOAD_DIR = path.join(directory, 'uploads')
const { app } = await import('../src/server.js')
const { config } = await import('../src/config.js')
const { db } = await import('../src/database/db.js')
const { default: bcrypt } = await import('bcryptjs')
const teacher = db.prepare("SELECT id FROM users WHERE username='teacher'").get().id
const student = db
  .prepare(
    "INSERT INTO users(username,password_hash,name,role) VALUES('preview-student',?,'测试同学','student')",
  )
  .run(bcrypt.hashSync('123456', 4)).lastInsertRowid
const course = db
  .prepare(
    "INSERT INTO courses(name,description,teacher_id,semester) VALUES('统一更新验收课程','仅用于测试，不含真实学生数据',?,'2026 秋季')",
  )
  .run(teacher).lastInsertRowid
db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(course, student)
db.prepare(
  "INSERT INTO assignments(course_id,title,description,type,deadline,status,allow_resubmit_count) VALUES(?,'文件作业验收','上传测试文件，验收提交回执和延期入口','document','2099-01-01 00:00:00','published',-1)",
).run(course)
const server = app.listen(config.port, '127.0.0.1', () =>
  console.log(`Isolated preview ready: http://localhost:${config.port}/`),
)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    server.close(() => {
      db.close()
      const systemTemporaryRoot = path.resolve(os.tmpdir()),
        resolvedPreviewDirectory = path.resolve(directory)
      if (
        path.dirname(resolvedPreviewDirectory) === systemTemporaryRoot &&
        path.basename(resolvedPreviewDirectory).startsWith('course-assistant-browser-preview-')
      )
        fs.rmSync(resolvedPreviewDirectory, { recursive: true, force: true })
      process.exit(0)
    }),
  )
