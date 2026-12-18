import { assert, loadHelpChapters, test } from './_support/help-manual.js'

test('help loads each role’s login note and handbook in order', async () => {
  for (const role of ['student', 'teacher']) {
    const login = await loadHelpChapters({ role, login: true })
    assert.deepEqual(
      login.map((chapter) => chapter.id),
      [`chapter-${role}-login`],
    )
    assert.match(login[0].body, role === 'student' ? /用学号/ : /用工号/)
  }
  const student = await loadHelpChapters({ role: 'student' })
  assert.deepEqual(
    student.map((chapter) => chapter.id),
    [
      'chapter-student-account',
      'chapter-student-course',
      'chapter-student-group',
      'chapter-student-submit',
      'chapter-student-notice',
      'chapter-student-material',
    ],
  )
  assert.match(student[3].body, /提交成功/)
  assert.match(student[3].body, /回执编号/)
  assert.deepEqual(await loadHelpChapters({ role: 'teacher' }), [])
})
