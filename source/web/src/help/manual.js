// Vite loads the requested Markdown chapters as frontend resources.
const documents = import.meta.glob('./*.md', { query: '?raw', import: 'default' })

const studentIndex = [
  {
    id: 'student-submit',
    title: '一、查看与提交作业',
    nav_title: '查看与提交作业',
    aliases: [
      'student-course',
      'login',
      'student-receipt',
      'student-group',
      'student-extension',
      'student-faq',
    ],
  },
  { id: 'student-notice', title: '二、通知', nav_title: '通知', aliases: [] },
  { id: 'student-material', title: '三、学习资料', nav_title: '学习资料', aliases: [] },
]

const teacherIndex = [
  {
    id: 'teacher-assignment',
    title: '一、作业管理',
    nav_title: '作业管理',
    aliases: ['teacher-grading', 'teacher-extension'],
  },
  { id: 'teacher-notice', title: '二、通知', nav_title: '通知', aliases: [] },
  { id: 'teacher-material', title: '三、学习资料', nav_title: '学习资料', aliases: [] },
  {
    id: 'teacher-course',
    title: '四、学生名单',
    nav_title: '学生名单',
    aliases: [],
  },
  { id: 'teacher-group', title: '五、分组', nav_title: '分组', aliases: [] },
  {
    id: 'teacher-summary',
    title: '六、成绩汇总',
    nav_title: '成绩汇总',
    aliases: ['teacher-archive'],
  },
  {
    id: 'maintenance',
    title: '七、GitHub 更新、绿联 NAS 部署与备份',
    nav_title: '更新与部署',
    aliases: [],
  },
]

export async function loadHelpChapters({ role, login = false }) {
  const selectedRole = role === 'teacher' ? 'teacher' : 'student'
  const selected = login
    ? [
        {
          id: selectedRole + '-login',
          title: selectedRole === 'teacher' ? '登录与课程' : '登录说明',
        },
      ]
    : selectedRole === 'teacher'
      ? teacherIndex
      : studentIndex
  return Promise.all(
    selected.map(async (chapter) => {
      const loadDocument = documents['./' + chapter.id + '.md']
      if (!loadDocument) throw new Error('缺少帮助章节：' + chapter.title)
      return { ...chapter, format: selectedRole + '-manual', body: await loadDocument() }
    }),
  )
}
