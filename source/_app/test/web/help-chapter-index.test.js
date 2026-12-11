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
  assert.match(student[3].body, /成功提示和回执/)
  const teacher = await loadHelpChapters({ role: 'teacher' })
  assert.deepEqual(
    teacher.map((chapter) => chapter.id),
    [
      'chapter-teacher-account',
      'chapter-teacher-course',
      'chapter-teacher-group',
      'chapter-teacher-assignment',
      'chapter-teacher-grading',
      'chapter-teacher-summary',
      'chapter-teacher-notice',
      'chapter-teacher-material',
      'chapter-maintenance',
    ],
  )
  assert.equal(teacher.at(-1).title, '更新与部署')
  assert.match(teacher[4].body, /延期申请/)
})
