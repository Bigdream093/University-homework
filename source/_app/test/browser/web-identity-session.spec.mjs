import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { loginActor } from './helpers/auth.mjs'

async function submitLogin(page, username = 'teacher') {
  await page.getByPlaceholder('教师工号 / 学生学号').fill(username)
  await page.getByPlaceholder('请输入密码').fill('123456')
  await page.getByRole('button', { name: '进入课程助手', exact: true }).click()
}

const session = (page) => page.evaluate(() => localStorage.getItem('hw_session'))
const logout = (page) => page.getByRole('button', { name: '退出', exact: true })

test('会话：刷新恢复登录，主动退出清除会话', async ({ page }) => {
  await page.goto('/login')
  await submitLogin(page)
  await expect(page).toHaveURL('/teacher/courses')
  const previousSession = await session(page)
  expect(previousSession).toBeTruthy()

  const courses = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/courses' && response.ok(),
  )
  await page.reload()
  await courses
  await expect(page).toHaveURL('/teacher/courses')
  expect(await session(page)).toBe(previousSession)
  await logout(page).click()
  await expect(page).toHaveURL('/login')
  expect(await session(page)).toBeNull()
  await page.goto('/teacher/courses')
  await expect(page).toHaveURL(
    (url) => url.pathname === '/login' && url.searchParams.get('redirect') === '/teacher/courses',
  )
})

test('会话：两个标签页同步登录与退出', async ({ page, context }) => {
  const other = await context.newPage()
  await other.goto('/help')
  await expect(other.getByRole('button', { name: '返回登录' })).toBeVisible()
  await page.goto('/login')
  await submitLogin(page)
  await expect(logout(other)).toBeVisible()
  await logout(page).click()
  await expect(logout(other)).toHaveCount(0)
  await expect(other.getByRole('button', { name: '返回登录' })).toBeVisible()
})

for (const role of ['teacher', 'student']) {
  test(`会话失效：${role} 重新登录后按角色选择落地页`, async ({ page, request }) => {
    let username = 'teacher'
    if (role === 'student') {
      username = `identity-${randomUUID()}`
      const actor = await loginActor(request, 'teacher')
      const headers = { Authorization: `Bearer ${actor.token}` }
      const course = await request.post('/api/courses', { headers, data: { name: username } })
      expect(course.status()).toBe(201)
      const { id } = await course.json()
      const student = await request.post(`/api/courses/${id}/students`, {
        headers,
        data: { username, name: '身份测试学生' },
      })
      expect(student.status()).toBe(201)
    }

    await page.goto('/login')
    const firstCourses = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/courses' && response.ok(),
    )
    await submitLogin(page)
    await expect(page).toHaveURL('/teacher/courses')
    await firstCourses
    const destination = '/teacher/courses?tab=overview#list'
    await page.route(
      '**/api/courses',
      (route) =>
        route.fulfill({
          status: 401,
          json: { message: '登录状态已失效' },
        }),
      { times: 1 },
    )
    await page.goto(destination)
    await expect(page).toHaveURL(
      (url) => url.pathname === '/login' && url.searchParams.get('redirect') === destination,
    )
    expect(await session(page)).toBeNull()

    await submitLogin(page, username)
    await expect(page).toHaveURL(role === 'teacher' ? destination : '/student/courses')
  })
}
