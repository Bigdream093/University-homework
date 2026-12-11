import {
  assert,
  ref,
  row,
  test,
  useSummaryWorkspace,
} from '../../_shared/test/_support/business-interactions.js'

test('汇总工作区：打开后局部更新成绩并跳到下一份，不重新加载汇总', async () => {
  const first = { id: 1, name: '甲', username: 's1', cells: { 1: row() } }
  const second = {
    id: 2,
    name: '乙',
    username: 's2',
    cells: { 1: row({ id: 11, api_base: '/submissions/11', group_name: '第二组' }) },
  }
  const students = ref([
    first,
    { name: '未交', cells: {} },
    second,
    { cells: { 1: row({ not_assigned: true }) } },
  ])
  const ticketBatches = []
  const workspace = useSummaryWorkspace(
    students,
    ref([{ id: 1 }]),
    async (ids) => ticketBatches.push(ids),
    async () => {},
    () => 1,
  )
  await workspace.openWorkspace(students.value[0], { id: 1 })
  assert.deepEqual(
    workspace.workspaceRows.value.map((record) => [record.api_base, record.name]),
    [
      ['/submissions/10', '甲'],
      ['/submissions/11', '第二组'],
    ],
  )
  assert.deepEqual(ticketBatches, [])
  const saved = { ...first.cells[1], status: 'graded', score: 80, comment: '完成' }
  await workspace.onWorkspaceSaved(saved, true, second.cells[1])
  assert.deepEqual(ticketBatches, [], '保存不会为其他提交签发图片票据')
  assert.equal(workspace.workspaceRow.value.api_base, '/submissions/11')
  assert.equal(workspace.workspaceRows.value[0].score, 80)
})
