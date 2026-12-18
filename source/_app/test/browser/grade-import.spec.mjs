import { randomUUID } from 'node:crypto'
import ExcelJS from 'exceljs'
import { expect, test } from '@playwright/test'
import { loginActor } from './helpers/auth.mjs'

test('成绩汇总：保存后刷新不丢失，Excel 预检不写分、确认后重算', async ({ page, request }) => {
  const teacher = await loginActor(request, 'teacher')
  const auth = (actor) => ({ Authorization: `Bearer ${actor.token}` })
  const headers = auth(teacher)
  async function post(path, data, actor = teacher) {
    const response = await request.post('/api' + path, { headers: auth(actor), data })
    expect(response.ok(), path + ': ' + (await response.text())).toBeTruthy()
    return response.json()
  }
  const username = 'grade-import-' + randomUUID().slice(0, 12)
  const course = await post('/courses', { name: '成绩导入浏览器验收 ' + username })
  const base = '/courses/' + course.id
  await post(base + '/students', { username, name: '测试学生' })
  const student = await loginActor(request, username)
  const works = []
  for (const title of ['验收平时作业', '验收期末作业']) {
    const assignment = await post(base + '/assignments', {
      title,
      assignment_summary: '测试说明',
      status: 'published',
      total_score: 100,
    })
    const submission = await request.post(`/api/assignments/${assignment.id}/submit`, {
      headers: auth(student),
      multipart: {
        content: '测试提交',
        base_version: 0,
        file: { name: '验收.txt', mimeType: 'text/plain', buffer: Buffer.from('fixture') },
      },
    })
    expect(submission.status(), await submission.text()).toBe(201)
    works.push(assignment)
  }
  async function summary() {
    const response = await request.get('/api' + base + '/summary', { headers })
    expect(response.ok()).toBe(true)
    return response.json()
  }
  await page.goto('/login')
  await page.evaluate(
    ({ token, user }) => localStorage.setItem('hw_session', JSON.stringify({ token, user })),
    teacher,
  )
  const gotoSummary = async () => {
    await page.goto('/teacher' + base)
    await page.getByRole('tab', { name: '成绩汇总', exact: true }).click()
  }
  await gotoSummary()
  const toolbar = page.locator('.summary-toolbar')
  const save = toolbar.getByRole('button', { name: '保存设置', exact: true })
  await expect(save).toBeDisabled()
  await expect(toolbar).toContainText('请选择期末作业后再保存')
  await toolbar.getByText('请选择期末作业（必选）', { exact: true }).click()
  await page.getByRole('option', { name: '验收期末作业', exact: true }).click()
  await toolbar.getByRole('button', { name: '占比设置', exact: true }).click()
  const weights = page.getByRole('dialog', { name: '成绩占比设置（平时作业）' })
  await weights.getByRole('button', { name: '平均分配', exact: true }).click()
  await expect(weights).toContainText('与平时占比（40%）一致')
  await weights.getByRole('button', { name: '返回核对', exact: true }).click()
  await expect(save).toBeEnabled()
  await save.click()
  await expect(toolbar).toContainText('成绩设置已保存')
  await gotoSummary()
  await expect(save).toBeDisabled()
  await expect(toolbar).toContainText('验收期末作业')
  expect((await summary()).assignments.find((a) => a.id === works[0].id).grade_weight).toBe(40)

  const openImport = async () => {
    await toolbar.getByRole('button', { name: '导入成绩表', exact: true }).click()
    return page.getByRole('dialog', { name: '导入成绩表', exact: true })
  }
  const templatePath = '**/summary/import-template'
  await page.route(templatePath, (route) =>
    route.fulfill({ status: 400, json: { message: '本课程暂无可导入的作业' } }),
  )
  await expect(toolbar.getByRole('button', { name: '更多导出选项' })).toHaveCount(0)
  await expect(toolbar.getByText('下载导入模板')).toHaveCount(0)
  const dialog = await openImport()
  await dialog.getByRole('button', { name: '下载导入模板', exact: true }).click()
  await expect(page.getByText('模板下载失败：本课程暂无可导入的作业')).toBeVisible()
  await expect(page.getByText('正在生成成绩导入模板…')).toHaveCount(0)
  await page.unroute(templatePath)
  const workbook = new ExcelJS.Workbook()
  const downloadEvent = page.waitForEvent('download')
  await dialog.getByRole('button', { name: '下载导入模板', exact: true }).click()
  const download = await downloadEvent
  await expect(page.getByText('已发起下载：' + download.suggestedFilename())).toBeVisible()
  await expect(page.getByText('正在生成成绩导入模板…')).toHaveCount(0)
  await workbook.xlsx.readFile(await download.path())
  const sheet = workbook.worksheets[0]
  const columns = []
  sheet.getRow(1).eachCell((cell, i) => {
    if (cell.text.includes('验收平时作业')) columns[0] = i
    if (cell.text.includes('验收期末作业')) columns[1] = i
  })
  expect(columns.filter(Boolean)).toHaveLength(2)
  let row
  sheet.eachRow((candidate) => {
    if (candidate.getCell(1).text === username) row = candidate
  })
  expect(row).toBeTruthy()
  const confirm = dialog.getByRole('button', { name: '确认导入', exact: true })
  async function upload() {
    await dialog.locator('input[type=file]').setInputFiles({
      name: '验收成绩.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
    })
  }
  row.getCell(columns[0]).value = 75
  row.getCell(columns[1]).value = 101
  await upload()
  await expect(dialog).toContainText('本次尚未写入成绩')
  await expect(confirm).toBeDisabled()
  expect((await summary()).students[0].cells[works[0].id].score).toBeNull()

  row.getCell(columns[1]).value = 90
  await upload()
  await expect(dialog).toContainText('2 条评分有变更，0 条问题')
  await expect(confirm).toBeEnabled()
  expect((await summary()).students[0].cells[works[1].id].score).toBeNull()
  await confirm.click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.summary-table')).toContainText('84.0')
  const after = await summary()
  expect(after.students[0].scores.total_score).toBe(84)
  const exported = page.waitForEvent('download')
  await toolbar.getByRole('button', { name: '导出成绩表', exact: true }).click()
  const grades = new ExcelJS.Workbook()
  await grades.xlsx.readFile(await (await exported).path())
  expect(grades.worksheets.map((sheet) => sheet.name)).toEqual(['成绩汇总', '成绩明细'])
  expect(grades.worksheets[0].getRow(1).values.slice(1)).toEqual([
    '姓名',
    '学号',
    '平时成绩',
    '期末成绩',
    '最终成绩',
  ])
  expect(grades.worksheets[0].getRow(2).values.slice(1)).toEqual(['测试学生', username, 75, 90, 84])
  expect(grades.worksheets[1].getRow(2).values.slice(3)).toEqual([75, 75, 90, 84])
})
