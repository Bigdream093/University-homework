import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { loginActor } from './helpers/auth.mjs'

test('教师编辑课程用途，双方栏目随同一课程切换，且窄屏选项可换行', async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const teacher = await loginActor(request, 'teacher')
  const headers = { Authorization: 'Bearer ' + teacher.token }
  const response = await request.post('/api/courses', {
    headers,
    data: { name: '课程用途浏览器验收', semester: '2027 春季', group_enabled: true },
  })
  expect(response.status()).toBe(201)
  const { id, name } = await response.json()
  const username = 'purpose-' + randomUUID()
  const added = await request.post('/api/courses/' + id + '/students', {
    headers,
    data: { username, name: '课程用途学生' },
  })
  expect(added.status()).toBe(201)
  const student = await loginActor(request, username)

  function seed(target, actor) {
    return target.addInitScript((session) => {
      localStorage.setItem('hw_session', JSON.stringify(session))
    }, actor)
  }
  const studentPage = await browser.newPage({ baseURL })
  try {
    await seed(page, teacher)
    await seed(studentPage, student)
    const tab = (target, name) => target.getByRole('tab', { name, exact: true })
    async function editPurpose(label, viewport) {
      await page.setViewportSize({ width: viewport, height: 900 })
      await page.goto('/teacher/courses')
      const card = page.locator('article').filter({ hasText: name })
      await card.getByRole('button', { name: '编辑', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: '编辑课程', exact: true })
      const groups = dialog.getByRole('radiogroup', { name: '是否启用分组作业' })
      const purpose = dialog.getByRole('radiogroup', { name: '课程用途' })
      await expect(groups.getByRole('radio', { name: '是', exact: true })).toBeChecked()
      const [left, right] = await Promise.all([groups.boundingBox(), purpose.boundingBox()])
      expect(left).toBeTruthy()
      expect(right).toBeTruthy()
      if (viewport > 400) {
        expect(left.x).toBeLessThan(right.x)
        expect(Math.abs(left.y - right.y)).toBeLessThan(3)
      } else {
        expect(left.y).toBeLessThan(right.y)
        expect(right.x + right.width).toBeLessThanOrEqual(viewport)
      }
      await purpose.getByText(label, { exact: true }).click()
      const saved = page.waitForResponse(
        (r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === '/api/courses/' + id,
      )
      await dialog.getByRole('button', { name: '保存修改', exact: true }).click()
      expect((await saved).status()).toBe(200)
      await expect(dialog).not.toBeVisible()
      await expect(card.getByText(label, { exact: true })).toBeVisible()
      await card.getByRole('link', { name, exact: true }).click()
      await expect(page).toHaveURL('/teacher/courses/' + id)
      await studentPage.goto('/student/courses/' + id)
      await expect(tab(page, '作业管理')).toBeVisible()
      await expect(tab(page, '成绩汇总')).toBeVisible()
      await expect(tab(page, '分组')).toBeVisible()
      await expect(tab(studentPage, '作业')).toBeVisible()
      await expect(tab(studentPage, '小组')).toBeVisible()
    }
    await editPurpose('作业发布', 1440)
    for (const label of ['通知', '学习资料']) {
      await expect(tab(page, label)).toHaveCount(0)
      await expect(tab(studentPage, label)).toHaveCount(0)
    }
    await editPurpose('日常教学', 320)
    for (const label of ['通知', '学习资料']) {
      await expect(tab(page, label)).toBeVisible()
      await expect(tab(studentPage, label)).toBeVisible()
    }
  } finally {
    await studentPage.close()
  }
})
