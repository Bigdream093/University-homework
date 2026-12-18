import { test, expect } from '@playwright/test'
import { loginActor } from './helpers/auth.mjs'
async function api(request, actor, method, route, data, status = 200) {
  const response = await request.fetch('/api' + route, {
    method,
    headers: actor ? { Authorization: 'Bearer ' + actor.token } : {},
    data,
  })
  expect(response.status(), method + ' ' + route + ': ' + (await response.text())).toBe(status)
  return response.json()
}

async function login(page, actor, target) {
  await page.goto('/login?redirect=' + encodeURIComponent(target))
  await page.getByPlaceholder('教师工号 / 学生学号').fill(actor.user.username)
  await page.getByPlaceholder('请输入密码').fill('123456')
  await page.getByRole('button', { name: '进入课程助手', exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname === target)
}
test('组长按姓名和学号邀请，学生核对组长并接受，移交后退出', async ({ page, request, context }) => {
  const teacher = await loginActor(request, 'teacher')
  const course = await api(
    request,
    teacher,
    'POST',
    '/courses',
    { name: '城乡规划设计', group_enabled: true },
    201,
  )
  const path = '/courses/' + course.id
  const users = []
  for (const name of ['陈同学', '王同学', '许同学', '李同学', '林同学']) {
    const username = String(26010101 + users.length)
    await api(request, teacher, 'POST', path + '/students', { username, name }, 201)
    users.push(await loginActor(request, username))
  }
  const [leader, member, applicant, guest, other] = users
  const group = await api(
    request,
    teacher,
    'POST',
    path + '/groups',
    { name: '场地调研组', leader_id: leader.user.id, member_ids: [member.user.id, leader.user.id] },
    201,
  )
  await api(
    request,
    teacher,
    'POST',
    path + '/groups',
    { name: '空间策略组', leader_id: other.user.id, member_ids: [other.user.id] },
    201,
  )
  const change = (actor, action) =>
    api(request, actor, 'POST', path + '/group-formation', {
      action,
      group_id: group.id,
      min_size: 1,
      max_size: 3,
    })
  await change(teacher, 'open')
  await change(applicant, 'request')
  async function enter(actor) {
    await context.clearCookies()
    await page.goto('/login')
    await page.evaluate(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
    await login(page, actor, '/student' + path)
    await page.getByRole('tab', { name: '小组', exact: true }).click()
    await expect(page.getByText('开放组队', { exact: true })).toBeVisible()
  }
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const shot = async (name, locator = page) => {
    if (process.env.GROUP_SCREENSHOTS)
      await locator.screenshot({
        path: '../docs/assets/screenshots/003-student-' + name + '.png',
        animations: 'disabled',
      })
  }
  const panel = page.locator('.formation')
  await enter(leader)
  await expect(panel.locator('.group-member-row').first()).toContainText('陈同学')
  await shot('overview')
  await shot('manage', panel)
  await btn('邀请同学').click()
  const search = page.getByPlaceholder('输入姓名或学号搜索')
  await expect(btn('已申请')).toBeDisabled()
  await shot('invite', page.locator('.el-dialog:visible'))
  await search.fill('李同学')
  await expect(page.locator('.invite-list .formation-row')).toHaveCount(1)
  await search.fill(guest.user.username)
  await btn('发送邀请').click()
  await expect(btn('已邀请')).toBeDisabled()
  await search.clear()
  await shot('send-invite', page.locator('.el-dialog:visible'))
  await enter(guest)
  await expect(panel.getByText(/收到邀请.*组长 陈同学/)).toBeVisible()
  await expect(panel.getByText(/空间策略组.*组长 林同学/)).toBeVisible()
  await expect(btn('已收到邀请')).toBeDisabled()
  await shot('join', panel)
  await shot('receive-invite')
  await btn('同意').click()
  await expect(panel.locator('.group-member-row')).toHaveCount(3)
  await enter(leader)
  await expect(btn('小组已满')).toBeDisabled()
  await btn('退出小组').click()
  await expect(btn('确认退出')).toBeVisible()
  await shot('leave-group', page.locator('.el-message-box'))
  await btn('取消').click()
  await panel
    .locator('.group-member-row')
    .filter({ hasText: '王同学' })
    .getByText('移交组长')
    .click()
  await shot('transfer', page.locator('.el-message-box'))
  await btn('确认移交').click()
  await expect(panel.locator('.group-member-row').first()).toContainText('王同学')
  await btn('退出小组').click()
  await btn('确认退出').click()
  await expect(panel.getByText(/场地调研组.*组长 王同学/)).toBeVisible()
})
