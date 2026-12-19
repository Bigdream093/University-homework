import { assert, execFileSync, fs, os, path, test } from './_support/migration.js'

test('production refuses UTC instead of Asia/Shanghai before creating or migrating the database', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-timezone-')),
    target = path.join(dir, 'data')
  const env = { ...process.env, NODE_ENV: 'production', TZ: 'UTC', DATA_DIR: target }
  try {
    assert.throws(() =>
      execFileSync(
        process.execPath,
        ['--input-type=module', '-e', "await import('./src/database/db.js')"],
        {
          cwd: path.resolve(import.meta.dirname, '../../server'),
          env,
          stdio: 'pipe',
        },
      ),
    )
    assert.equal(fs.existsSync(target), false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
