import { expect, test } from '@playwright/test'
import { loginActor } from './helpers/auth.mjs'

test('成绩汇总：期末只出现一次，按百分制显示并可批改，调整期间总分待定', async ({
  page,
  request,
}) => {
  const teacher = await loginActor(request, 'teacher')
  async function api(actor, method, path, data, status = 200) {
    const response = await request.fetch('/api' + path, {
      method,
      headers: { Authorization: 'Bearer ' + actor.token },
      ...(method === 'POST' && path.endsWith('/submit')
        ? {
            multipart: {
              ...data,
              file: { name: 'work.txt', mimeType: 'text/plain', buffer: Buffer.from('fixture') },
            },
          }
        : { data }),
    })
    expect(response.status(), method + ' ' + path + ': ' + (await response.text())).toBe(status)
    return response.json()
  }
  const course = await api(teacher, 'POST', '/courses', { name: '期末单列验收' }, 201)
  const coursePath = '/courses/' + course.id
  const studentNames = ['已评分同学', '待批改同学', '已退回同学', '未提交同学']
  const actors = []
  for (const [index, name] of studentNames.entries()) {
    const username = '26008500' + (index + 1)
    await api(teacher, 'POST', coursePath + '/students', { username, name }, 201)
    actors.push(await loginActor(request, username))
  }
  const createAssignment = (title, total_score) =>
    api(
      teacher,
      'POST',
      coursePath + '/assignments',
      { title, assignment_summary: title, status: 'published', total_score },
      201,
    )
  const daily = await createAssignment('日常调研', 100)
  const final = await createAssignment('期末作品', 50)
  const working = (id) => '/assignments/' + id
  const submit = (actor, assignment) =>
    api(
      actor,
      'POST',
      working(assignment.id) + '/submit',
      { content: '课程验收数据', base_version: 0 },
      201,
    )
  const submitAndGet = async (actor, assignment) => {
    await submit(actor, assignment)
    return api(actor, 'GET', working(assignment.id) + '/my-submission')
  }
  const setGrade = (assignment, row, score) =>
    api(teacher, 'POST', working(assignment.id) + '/grade', {
      kind: 'individual',
      id: row.id,
      score,
    })
  await setGrade(daily, await submitAndGet(actors[0], daily), 92)
  await setGrade(final, await submitAndGet(actors[0], final), 40)
  await submit(actors[1], final)
  const returned = await submitAndGet(actors[2], final)
  const returns = await api(teacher, 'POST', working(final.id) + '/batch-return', {
    items: [{ kind: 'individual', id: returned.id }],
    returned_reason: '验收退回',
  })
  expect(returns.success_count).toBe(1)
  await api(teacher, 'POST', working(final.id) + '/close')
  await api(teacher, 'PUT', coursePath + '/grade-config', {
    daily_ratio: 40,
    final_ratio: 60,
    final_assignment_id: final.id,
    weights: [{ assignment_id: daily.id, grade_weight: 40 }],
  })

  const errors = []
  page.on('pageerror', (reason) => errors.push(reason.message))
  await page.addInitScript((session) => {
    localStorage.setItem('hw_session', JSON.stringify(session))
  }, teacher)
  await page.goto('/teacher' + coursePath)
  await page.getByRole('tab', { name: '成绩汇总', exact: true }).click()
  const table = page.locator('.summary-table')
  const headers = table.getByRole('columnheader')
  const row = (name) =>
    table.locator('tbody tr').filter({ has: page.getByText(name, { exact: true }) })
  await expect(headers.filter({ hasText: '期末作品' })).toHaveCount(1)
  await expect(headers.filter({ hasText: '期末成绩' })).toContainText('期末作品')
  await expect(headers.filter({ hasText: '期末成绩' })).toContainText('60%')
  const grade = row(studentNames[0]).getByRole('button', { name: '80.0', exact: true })
  await expect(grade).toBeVisible()
  await expect(row(studentNames[0]).locator('.total')).toHaveText('84.8')
  await expect(
    row(studentNames[1]).getByRole('button', { name: '待批改', exact: true }),
  ).toBeVisible()
  await expect(
    row(studentNames[2]).getByRole('button', { name: '已退回', exact: true }),
  ).toBeVisible()
  await grade.click()
  const workspace = page.getByRole('dialog', { name: '作业批改 · ' + studentNames[0] })
  await expect(workspace).toContainText(/已评分：40\s*\/\s*50/)
  await workspace.getByRole('button', { name: '关闭', exact: true }).click()

  const missing = row(studentNames[3]).getByRole('button', { name: '未交', exact: true }).last()
  await missing.click()
  const confirmation = page.getByRole('dialog', { name: '确认记分' })
  await expect(confirmation).toContainText('期末作品')
  await confirmation.locator('.el-message-box__btns .el-button--primary').click()
  await expect(row(studentNames[3]).getByText('0.0', { exact: true })).toBeVisible()

  const compact = page.getByText('仅显示课程成绩', { exact: true })
  await compact.click()
  await expect(headers.filter({ hasText: '期末作品' })).toHaveCount(0)
  await expect(row(studentNames[0]).getByText('80.0', { exact: true })).toBeVisible()
  await expect(row(studentNames[0]).getByRole('button', { name: '80.0', exact: true })).toHaveCount(
    0,
  )
  await compact.click()

  await page.locator('.summary-config-row .el-select').click()
  await page.getByRole('option', { name: '日常调研' }).click()
  await expect(headers.filter({ hasText: '期末成绩' })).toContainText('日常调研')
  await expect(headers.filter({ hasText: '日常调研' })).toHaveCount(1)
  await expect(
    row(studentNames[0]).getByRole('button', { name: '92.0', exact: true }),
  ).toBeVisible()
  await expect(row(studentNames[0]).locator('.total')).toHaveText('待定')
  await expect(page.getByRole('button', { name: '保存设置' })).toBeDisabled()
  expect(errors).toEqual([])
})
