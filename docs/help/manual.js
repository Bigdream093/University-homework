const documents = import.meta.glob(['./student-*.md', './teacher-login.md'], {
  query: '?raw',
  import: 'default',
})

const studentIndex = [
  ['student-account', '账号与登录'],
  ['student-course', '我的课程'],
  ['student-group', '小组与组队'],
  ['student-submit', '查看与提交作业'],
  ['student-notice', '通知'],
  ['student-material', '学习资料'],
]

export async function loadHelpChapters({ role, login = false }) {
  const teacher = role === 'teacher'
  const selected = login
    ? [[teacher ? 'teacher-login' : 'student-login', teacher ? '教师登录' : '学生登录']]
    : teacher
      ? []
      : studentIndex

  return Promise.all(
    selected.map(async ([name, title]) => {
      const loadDocument = documents[`./${name}.md`]
      if (!loadDocument) throw new Error('缺少帮助章节：' + title)
      return { id: `chapter-${name}`, title, body: await loadDocument() }
    }),
  )
}
