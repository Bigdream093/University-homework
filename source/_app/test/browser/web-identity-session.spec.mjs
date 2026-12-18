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

for (const desktop of [false, true]) {
  test(`密码眼睛：${desktop ? 'Windows 保存的凭据仅占位' : '浏览器空密码不切换'}，手动输入可显隐`, async ({
    page,
  }) => {
    if (desktop) {
      await page.addInitScript(() => {
        window.kexuDesktop = {
          getSavedCredentials: async () => ({
            available: true,
            status: 'saved',
            credentials: { username: 'fixture-account' },
          }),
          saveCredentials: async () => {},
          clearCredentials: async () => {},
        }
      })
    }
    await page.goto('/login')
    const input = page.locator('input[autocomplete="current-password"]')
    const eye = page.locator('button.password-toggle')
    await expect(eye).toBeVisible()
    await expect(eye).toBeDisabled()
    await expect(input).toHaveValue('')
    if (desktop) {
      await expect(input).toHaveAttribute('placeholder', '••••••••')
      await expect(eye).toHaveAccessibleName('已保存密码，可直接登录')
      await expect(page.getByText('如需查看', { exact: false })).toHaveCount(0)
    }
    await input.fill('fixture-password')
    await expect(eye).toBeEnabled()
    await eye.click()
    await expect(input).toHaveAttribute('type', 'text')
    await expect(input).toHaveValue('fixture-password')
    await expect(eye).toHaveAccessibleName('隐藏密码')
    await eye.focus()
    await eye.press('Enter')
    await expect(input).toHaveAttribute('type', 'password')
    await expect(input).toHaveValue('fixture-password')
    await eye.click()
    await input.fill('')
    await expect(input).toHaveAttribute('type', 'password')
    await expect(eye).toBeDisabled()
    await input.fill('second-fixture')
    await expect(input).toHaveAttribute('type', 'password')
    await expect(eye).toHaveAccessibleName('显示密码')
  })
}

test('Windows：已有保存的密码时直接登录，无需手动输入', async ({ page, request }) => {
  const actor = await loginActor(request, 'teacher')
  await page.addInitScript((result) => {
    window.kexuDesktop = {
      getSavedCredentials: async () => ({
        available: true,
        status: 'saved',
        credentials: { username: result.user.username },
      }),
      saveCredentials: async () => {},
      clearCredentials: async () => {},
      loginWithSavedPassword: async (username) => {
        window.savedLoginUsername = username
        return { status: 200, data: result }
      },
    }
  }, actor)
  let manualRequests = 0
  await page.route('**/api/auth/login', (route) => {
    manualRequests++
    return route.abort()
  })
  await page.goto('/login')
  await expect(page.locator('input[autocomplete="current-password"]')).toHaveValue('')
  await expect(page.locator('input[autocomplete="current-password"]')).toHaveAttribute(
    'placeholder',
    '••••••••',
  )
  await expect(page.getByText('如需查看', { exact: false })).toHaveCount(0)
  await page.getByRole('button', { name: '进入课程助手', exact: true }).click()
  await expect(page).toHaveURL('/teacher/courses')
  expect(await page.evaluate(() => window.savedLoginUsername)).toBe(actor.user.username)
  expect(manualRequests).toBe(0)
})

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

test('会话失效：师生重新登录后各回正确页面', async ({ browser, request, baseURL }) => {
  for (const role of ['teacher', 'student']) {
    await test.step(role, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        let username = 'teacher'
        if (role === 'student') {
          username = `identity-${randomUUID()}`
          const actor = await loginActor(request, 'teacher')
          const headers = { Authorization: `Bearer ${actor.token}` }
          const course = await request.post('/api/courses', {
            headers,
            data: { name: username },
          })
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
      } finally {
        await context.close()
      }
    })
  }
})
