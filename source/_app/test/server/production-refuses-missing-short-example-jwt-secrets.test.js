import { assert, execFileSync, path, test } from './_support/migration.js'

test('production refuses missing, short and example JWT secrets', () => {
  const cwd = path.resolve(import.meta.dirname, '../../server'),
    code = "await import('./src/config.js')"
  const run = (extra) =>
    execFileSync(process.execPath, ['--input-type=module', '-e', code], {
      cwd,
      env: { ...process.env, NODE_ENV: 'production', TZ: 'Asia/Shanghai', ...extra },
      stdio: 'pipe',
    })
  for (const JWT_SECRET of ['', 'too-short', 'replace-with-a-long-random-string'])
    assert.throws(() => run({ JWT_SECRET }))
  assert.doesNotThrow(() => run({ JWT_SECRET: 'a-secure-production-secret-with-32-bytes' }))
})
