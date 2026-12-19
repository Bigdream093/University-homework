import { Database, assert, execFileSync, fs, os, path, test } from './_support/migration.js'
import { migrate } from '../../server/src/database/migrations.js'

// These defaults predate the baseline. Current writes supply their timestamps explicitly.
const legacyTimestampDefaults = new Map([
  ['users', ['created_at']],
  ['courses', ['created_at']],
  ['course_students', ['joined_at']],
  ['assignments', ['created_at', 'updated_at']],
  ['materials', ['created_at']],
])

function schemaContract(db) {
  const objects = db
    .prepare(`
      SELECT name, type, tbl_name, CASE WHEN type <> 'table' THEN sql END AS definition
      FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name
    `)
    .all()
  const columns = db.prepare(
    'SELECT name,type,"notnull",dflt_value,pk FROM pragma_table_info(?) ORDER BY name',
  )
  const references = db.prepare(`
    SELECT "from", "table", "to", on_update, on_delete
    FROM pragma_foreign_key_list(?) ORDER BY "from", "table", "to"
  `)
  return objects.map((object) => {
    if (object.type !== 'table') return object
    return {
      ...object,
      columns: columns.all(object.name).map((column) => {
        if (legacyTimestampDefaults.get(object.name)?.includes(column.name))
          return { ...column, dflt_value: undefined }
        return column
      }),
      references: references.all(object.name).map((reference) => {
        // The old materials table relies on explicit deletion by the application.
        if (object.name === 'materials' && reference.from === 'course_id')
          return { ...reference, on_delete: undefined }
        return reference
      }),
    }
  })
}

function courseWorkflow(db) {
  db.exec('SAVEPOINT schema_workflow')
  try {
    const user = db.prepare('INSERT INTO users(username,password_hash,name,role) VALUES(?,?,?,?)')
    const teacher = user.run('schema-teacher', 'unused', '教师', 'teacher').lastInsertRowid
    const student = user.run('schema-student', 'unused', '学生', 'student').lastInsertRowid
    const course = db
      .prepare('INSERT INTO courses(name,teacher_id) VALUES(?,?)')
      .run('验收课程', teacher).lastInsertRowid
    db.prepare('INSERT INTO course_students(course_id,student_id) VALUES(?,?)').run(course, student)
    const assignment = db
      .prepare('INSERT INTO assignments(course_id,title,status,max_file_mb) VALUES(?,?,?,?)')
      .run(course, '验收作业', 'published', 200).lastInsertRowid
    const submission = db
      .prepare('INSERT INTO submissions(assignment_id,student_id,content) VALUES(?,?,?)')
      .run(assignment, student, '验收内容').lastInsertRowid
    db.prepare("UPDATE submissions SET status='graded',score=82 WHERE id=?").run(submission)
    return db
      .prepare(`
        SELECT c.status AS course_status, a.work_mode, a.max_file_mb, s.content, s.status, s.score
        FROM submissions s JOIN assignments a ON a.id=s.assignment_id
        JOIN course_students cs ON cs.course_id=a.course_id AND cs.student_id=s.student_id
        JOIN courses c ON c.id=cs.course_id WHERE s.id=?
      `)
      .get(submission)
  } finally {
    db.exec('ROLLBACK TO schema_workflow; RELEASE schema_workflow')
  }
}

test('legacy database migration preserves rows, timestamps and files; second boot is stable', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-migration-')),
    file = path.join(dir, 'homework.sqlite'),
    uploads = path.join(dir, 'uploads')
  fs.mkdirSync(uploads)
  const attachment = path.join(uploads, 'legacy.txt')
  fs.writeFileSync(attachment, 'historic submission')
  const legacy = new Database(file)
  legacy.exec(`
 CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'student',status TEXT NOT NULL DEFAULT 'active',must_change_password INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
 CREATE TABLE courses(id INTEGER PRIMARY KEY,name TEXT NOT NULL,code TEXT,description TEXT,teacher_id INTEGER NOT NULL REFERENCES users(id),invite_code TEXT UNIQUE,created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
 CREATE TABLE course_students(id INTEGER PRIMARY KEY,course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES users(id),joined_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),UNIQUE(course_id,student_id));
 CREATE TABLE assignments(id INTEGER PRIMARY KEY,course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT,type TEXT NOT NULL DEFAULT 'document',deadline TEXT,total_score REAL DEFAULT 100,allow_resubmit_count INTEGER DEFAULT 1,status TEXT NOT NULL DEFAULT 'draft',created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
 CREATE TABLE submissions(id INTEGER PRIMARY KEY,assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES users(id),content TEXT,file_url TEXT,file_name TEXT,file_size INTEGER,file_type TEXT,submit_count INTEGER DEFAULT 0,status TEXT NOT NULL DEFAULT 'submitted',score REAL,comment TEXT,returned_reason TEXT,is_late INTEGER DEFAULT 0,submitted_at TEXT,graded_at TEXT,UNIQUE(assignment_id,student_id));
 CREATE TABLE submission_history(id INTEGER PRIMARY KEY,submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,file_url TEXT,file_name TEXT,file_size INTEGER,file_type TEXT,content TEXT,is_late INTEGER DEFAULT 0,submitted_at TEXT NOT NULL);
 INSERT INTO users(id,username,password_hash,name,role,created_at) VALUES(100,'legacy-teacher','not-a-login','历史教师','teacher','2020-01-01 12:00:00'),(101,'legacy-student','not-a-login','历史学生','student','2020-01-01 12:00:00');
 INSERT INTO courses(id,name,teacher_id,invite_code,created_at) VALUES(100,'旧课程',100,'OLD001','2020-01-01 12:00:00');
 INSERT INTO course_students(id,course_id,student_id) VALUES(100,100,101);
 INSERT INTO assignments(id,course_id,title,status,created_at,updated_at) VALUES(100,100,'旧作业','published','2020-01-01 12:00:00','2020-01-01 12:00:00');
 CREATE TABLE course_questions(id INTEGER PRIMARY KEY,course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES users(id),content TEXT NOT NULL);
 CREATE TABLE question_replies(id INTEGER PRIMARY KEY,question_id INTEGER NOT NULL REFERENCES course_questions(id) ON DELETE CASCADE);
 CREATE TABLE question_publications(id INTEGER PRIMARY KEY,question_id INTEGER NOT NULL REFERENCES course_questions(id) ON DELETE CASCADE);
 CREATE TABLE question_visibility_events(id INTEGER PRIMARY KEY,question_id INTEGER NOT NULL REFERENCES course_questions(id) ON DELETE CASCADE);
 INSERT INTO course_questions(id,course_id,student_id,content) VALUES(100,100,101,'旧提问');
 INSERT INTO question_replies VALUES(100,100);
 INSERT INTO question_publications VALUES(100,100);
 INSERT INTO question_visibility_events VALUES(100,100);
 `)
  legacy
    .prepare(
      "INSERT INTO submissions(id,assignment_id,student_id,file_url,file_name,submit_count,submitted_at) VALUES(100,100,101,?,'旧文件.txt',2,'2020-01-02 12:00:00')",
    )
    .run(attachment)
  legacy
    .prepare(
      "INSERT INTO submission_history(id,submission_id,file_url,file_name,submitted_at) VALUES(100,100,?,'旧文件.txt','2020-01-02 12:00:00')",
    )
    .run(attachment)
  legacy.exec(
    "INSERT INTO submission_history(id,submission_id,file_url,file_name,submitted_at) VALUES(101,100,NULL,'已丢失引用.txt','2020-01-01 12:00:00')",
  )
  legacy.exec(`CREATE TABLE materials (id INTEGER PRIMARY KEY AUTOINCREMENT,course_id INTEGER NOT NULL REFERENCES courses(id),teacher_id INTEGER NOT NULL REFERENCES users(id),title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',file_url TEXT,file_name TEXT,file_size INTEGER,file_type TEXT,created_at TEXT NOT NULL DEFAULT '2020-01-01 12:00:00');
    INSERT INTO materials(id,course_id,teacher_id,title) VALUES(101,100,100,'旧资料一'),(102,100,100,'旧资料二');`)
  legacy.close()
  const code =
    "const {db}=await import('./src/database/db.js');console.log(JSON.stringify({course:db.prepare('SELECT id,created_at,status,semester,invite_code FROM courses WHERE id=100').get(),a:db.prepare('SELECT work_mode,max_file_mb FROM assignments WHERE id=100').get(),submission:db.prepare('SELECT submit_count,resubmit_count FROM submissions WHERE id=100').get(),history:db.prepare('SELECT id,file_url,file_state,submitted_at FROM submission_history ORDER BY id').all(),migration:db.prepare('SELECT * FROM schema_migrations').all(),materials:db.prepare('SELECT id,created_at FROM materials ORDER BY sort_order,id').all(),users:db.prepare('SELECT id,username,password_hash FROM users WHERE id IN (100,101) ORDER BY id').all(),userColumns:db.pragma('table_info(users)').map(column=>column.name),foreign:db.pragma('foreign_key_check')}));db.close();"
  const run = () =>
    JSON.parse(
      execFileSync(process.execPath, ['--input-type=module', '-e', code], {
        cwd: path.resolve(import.meta.dirname, '../../server'),
        env: { ...process.env, NODE_ENV: 'test', TZ: 'UTC', DATA_DIR: dir, UPLOAD_DIR: uploads },
        encoding: 'utf8',
      }).trim(),
    )
  try {
    const first = run(),
      second = run()
    assert.deepEqual(second, first)
    const migrated = new Database(file)
    const fresh = new Database(':memory:')
    try {
      migrated.pragma('foreign_keys = ON')
      fresh.pragma('foreign_keys = ON')
      migrate(fresh)
      assert.deepEqual(schemaContract(migrated), schemaContract(fresh))
      const expectedWorkflow = {
        course_status: 'active',
        work_mode: 'individual',
        max_file_mb: 200,
        content: '验收内容',
        status: 'graded',
        score: 82,
      }
      assert.deepEqual(courseWorkflow(fresh), expectedWorkflow)
      assert.deepEqual(courseWorkflow(migrated), expectedWorkflow)
      const retired = migrated
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND (name='course_questions' OR name LIKE 'question_%')",
        )
        .all()
      assert.deepEqual(retired, [])
    } finally {
      fresh.close()
      migrated.close()
    }
    assert.deepEqual(first.users, [
      { id: 100, username: 'legacy-teacher', password_hash: 'not-a-login' },
      { id: 101, username: 'legacy-student', password_hash: 'not-a-login' },
    ])
    assert.ok(!first.userColumns.includes('must_change_password'))
    assert.ok(!first.userColumns.includes('temporary_password_active'))
    assert.equal(first.course.created_at, '2020-01-01 12:00:00')
    assert.equal(first.course.status, 'active')
    assert.equal(first.course.semester, '')
    assert.equal(first.course.invite_code, 'OLD001')
    assert.equal(first.a.work_mode, 'individual')
    assert.equal(first.a.max_file_mb, 200)
    assert.deepEqual(first.submission, { submit_count: 2, resubmit_count: 1 })
    assert.equal(first.history.length, 2)
    assert.equal(first.history[1].file_state, 'legacy_unknown')
    assert.deepEqual(
      first.materials.map((row) => row.id),
      [102, 101],
    )
    assert.ok(first.materials.every((row) => row.created_at === '2020-01-01 12:00:00'))
    assert.deepEqual(first.foreign, [])
    assert.equal(fs.readFileSync(attachment, 'utf8'), 'historic submission')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
