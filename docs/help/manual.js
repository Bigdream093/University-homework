const documents = import.meta.glob('./*.md', { query: '?raw', import: 'default' })

const studentIndex = [
  ['student-account', '账号与登录'],
  ['student-course', '我的课程'],
  ['student-group', '小组与组队'],
  ['student-submit', '查看与提交作业'],
  ['student-notice', '通知'],
  ['student-material', '学习资料'],
]

const teacherIndex = [
  ['teacher-account', '账号与登录'],
  ['teacher-course', '课程与学生名单'],
  ['teacher-group', '分组'],
  ['teacher-assignment', '作业管理'],
  ['teacher-grading', '提交与批改'],
  ['teacher-summary', '成绩汇总'],
  ['teacher-notice', '通知'],
  ['teacher-material', '学习资料'],
  ['maintenance', '更新与部署'],
]

export async function loadHelpChapters({ role, login = false }) {
  const teacher = role === 'teacher'
  const selected = login
    ? [[teacher ? 'teacher-login' : 'student-login', teacher ? '教师登录' : '学生登录']]
    : teacher
      ? teacherIndex
      : studentIndex

  return Promise.all(
    selected.map(async ([name, title]) => {
      const loadDocument = documents[`./${name}.md`]
      if (!loadDocument) throw new Error('缺少帮助章节：' + title)
      return { id: `chapter-${name}`, title, body: await loadDocument() }
    }),
  )
}
