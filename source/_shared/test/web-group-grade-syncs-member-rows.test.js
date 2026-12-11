import {
  assert,
  ref,
  row,
  student,
  test,
  useSummaryWorkspace,
} from './_support/business-interactions.js'

test('汇总工作区：一份小组评分同步全部成员行', async () => {
  const group = row({ api_base: '/group-submissions/10', kind: 'group' })
  const students = ref([
    { id: 1, cells: { 1: { ...group } } },
    { id: 2, cells: { 1: { ...group } } },
    { id: 3, cells: { 1: row({ id: 11, api_base: '/group-submissions/11' }) } },
  ])
  const workspace = useSummaryWorkspace(
    students,
    ref([{ id: 1 }]),
    async () => {},
    () => {},
    () => 1,
  )
  await workspace.onWorkspaceSaved(
    { ...group, status: 'graded', score: 90, comment: '完成' },
    false,
  )
  assert.deepEqual(
    students.value.map((student) => student.cells[1].score),
    [90, 90, null],
  )
})
