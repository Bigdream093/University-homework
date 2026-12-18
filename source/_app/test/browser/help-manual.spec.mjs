import { test, expect } from '@playwright/test'
import { loginActor } from './helpers/auth.mjs'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/help**', (route) => route.abort())
})

test('师生登录帮助首次点击均不受残留登录状态影响', async ({ browser, baseURL }) => {
  for (const role of ['teacher', 'student']) {
    await test.step(role, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        await page.route('**/api/help**', (route) => route.abort())
        await page.addInitScript((role) => {
          Object.defineProperty(navigator, 'userAgent', {
            value: `Kexu${role === 'teacher' ? 'Teacher' : 'Student'}`,
          })
          localStorage.setItem('hw_user', JSON.stringify({ id: 1, role, name: '旧登录用户' }))
          localStorage.setItem('hw_token', 'expired-token')
        }, role)
        const helpRequests = []
        page.on('request', (request) => {
          if (new URL(request.url()).pathname.startsWith('/api/help'))
            helpRequests.push(request.url())
        })
        await page.goto('/login')
        for (let attempt = 0; attempt < 2; attempt++) {
          await page.getByRole('link', { name: '登录帮助', exact: true }).click()
          await expect(page.getByRole('heading', { level: 1 })).toHaveText('登录帮助')
          await expect(page.locator('article')).toHaveAttribute('id', 'chapter-student-login')
          if (role === 'teacher')
            await page
              .locator('.help-role-switch .el-radio-button')
              .filter({ hasText: '教师端' })
              .click()
          await expect(page.locator('article')).toHaveAttribute('id', `chapter-${role}-login`)
          await expect(page.getByRole('navigation', { name: '说明书章节' })).toHaveCount(0)
          await expect(page.locator('.topbar')).toHaveCount(0)
          await page.getByRole('button', { name: '返回登录', exact: true }).click()
        }
        expect(helpRequests).toHaveLength(0)
      } finally {
        await context.close()
      }
    })
  }
})

test('登录前只展示对应角色的登录说明', async ({ page }, testInfo) => {
  await page.goto('/help')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('登录帮助')
  await expect(page.getByRole('navigation', { name: '说明书章节' })).toHaveCount(0)
  await expect(page.locator('article')).toContainText('忘记密码')
  await page.locator('.help-role-switch .el-radio-button').filter({ hasText: '教师端' }).click()
  await expect(page.locator('article')).toContainText('用工号和密码登录')
  await expect(page.locator('article')).not.toContainText('新建课程')
  await expect(page.getByRole('button', { name: /下载完整手册|打印|返回上一页/ })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('login-help.png'), fullPage: true })
  await page.getByRole('button', { name: '返回登录', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  const help = page.getByRole('link', { name: '登录帮助' })
  const loginButton = page.getByRole('button', { name: '进入课程助手', exact: true })
  expect((await help.boundingBox()).y).toBeGreaterThan((await loginButton.boundingBox()).y)
})

async function actor(request, role) {
  const teacher = await loginActor(request, 'teacher')
  if (role === 'teacher') return teacher
  const headers = { Authorization: 'Bearer ' + teacher.token }
  const course = await (
    await request.post('/api/courses', { headers, data: { name: '说明书验收' } })
  ).json()
  const username = 'manual-' + Date.now()
  expect(
    (
      await request.post(`/api/courses/${course.id}/students`, {
        headers,
        data: { username, name: '说明书验收学生' },
      })
    ).status(),
  ).toBe(201)
  return loginActor(request, username)
}
test('教师登录后无手册入口，学生保留章节直达和窄屏导航', async ({
  browser,
  request,
  baseURL,
}, testInfo) => {
  for (const role of ['student', 'teacher']) {
    await test.step(role, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        await page.route('**/api/help**', (route) => route.abort())
        const user = await actor(request, role)
        await page.addInitScript((value) => {
          localStorage.setItem(
            'hw_session',
            JSON.stringify({ token: value.token, user: value.user }),
          )
        }, user)
        await page.goto(
          role === 'student' ? '/help#chapter-student-submit' : '/help#chapter-maintenance',
        )
        if (role === 'teacher') {
          await expect(page).toHaveURL(/\/teacher\/courses$/)
          const menu = page.locator('#main-navigation')
          await expect(menu.getByRole('button', { name: '课程管理' })).toBeVisible()
          await expect(menu.getByRole('button', { name: '帮助' })).toHaveCount(0)
          await page.setViewportSize({ width: 390, height: 844 })
          await page.getByRole('button', { name: '菜单', exact: true }).click()
          await expect(menu.getByRole('button', { name: '修改密码' })).toBeVisible()
          await expect(menu.getByRole('button', { name: '帮助' })).toHaveCount(0)
          return
        }
        const navigation = page.getByRole('navigation', { name: '说明书章节' })
        await expect(navigation.getByRole('link')).toHaveCount(6)
        await expect(page.getByRole('heading', { level: 2 })).toHaveText('查看与提交作业')
        await expect(navigation.getByRole('link')).toHaveText([
          '账号与登录',
          '我的课程',
          '小组与组队',
          '查看与提交作业',
          '通知',
          '学习资料',
        ])
        await expect(page.locator('article')).toContainText('回执')

        await expect(page.locator('.help-intro')).toHaveCount(0)
        await expect(page.getByRole('button', { name: '返回登录', exact: true })).toHaveCount(0)
        await page.screenshot({
          path: testInfo.outputPath(`${role}-manual-desktop.png`),
          fullPage: true,
        })
        await page.setViewportSize({ width: 390, height: 844 })
        await navigation.getByRole('link', { name: '通知', exact: true }).click()
        await expect(page.getByRole('heading', { level: 2 })).toHaveText('通知')
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        )
        await page.getByRole('button', { name: '菜单', exact: true }).click()
        await expect(
          page.locator('#main-navigation').getByRole('button', { name: '帮助', exact: true }),
        ).toBeVisible()
        await page.screenshot({
          path: testInfo.outputPath(`${role}-manual-mobile.png`),
          fullPage: true,
        })
      } finally {
        await context.close()
      }
    })
  }
})
