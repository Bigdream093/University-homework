import { test, expect } from '@playwright/test'
import ExcelJS from 'exceljs'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import { loginActor } from './helpers/auth.mjs'

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  'base64',
)

async function api(request, actor, method, route, data, status = 200) {
  const response = await request.fetch('/api' + route, {
    method,
    headers: actor ? { Authorization: 'Bearer ' + actor.token } : {},
    ...(method === 'POST' && route.endsWith('/submit') && data?.content
      ? {
          multipart: {
            ...data,
            file: { name: 'work.zip', mimeType: 'application/zip', buffer: Buffer.from('work') },
          },
        }
      : { data }),
  })
  expect(response.status(), method + ' ' + route + ': ' + (await response.text())).toBe(status)
  return response.json()
}
async function fixture(
  request,
  { group = false, simple = false, question = false, names = {}, onOpen } = {},
) {
  const teacher = await loginActor(request, 'teacher')
  const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  const course = await api(
    request,
    teacher,
    'POST',
    '/courses',
    { name: '浏览器验收-' + suffix, group_enabled: group },
    201,
  )
  const users = []
  for (const role of ['leader', 'member', 'other']) {
    const username = role + '-' + suffix
    await api(
      request,
      teacher,
      'POST',
      `/courses/${course.id}/students`,
      { username, name: names[role] || role },
      201,
    )
    users.push(await loginActor(request, username))
  }
  const [student, member, other] = users
  if (group) {
    const primaryGroup = await api(
      request,
      teacher,
      'POST',
      `/courses/${course.id}/groups`,
      {
        name: '浏览器小组',
        member_ids: [student.user.id, member.user.id],
        leader_id: student.user.id,
      },
      201,
    )
    await api(
      request,
      teacher,
      'POST',
      `/courses/${course.id}/groups`,
      {
        member_ids: [other.user.id],
        leader_id: other.user.id,
      },
      201,
    )
    const formation = `/courses/${course.id}/group-formation`
    await api(request, teacher, 'POST', formation, {
      action: 'open',
      min_size: 1,
      max_size: onOpen ? 3 : 2,
    })
    await onOpen?.({ teacher, student, course, group: primaryGroup })
    await api(request, teacher, 'POST', formation, { action: 'review' })
    await api(request, teacher, 'POST', formation, { action: 'lock' })
  }
  const assignment = await api(
    request,
    teacher,
    'POST',
    `/courses/${course.id}/assignments`,
    {
      assignment_summary: '作业任务说明',
      title: '浏览器作业',
      ...(question ? { required_answer: '填写说明' } : {}),
      status: 'published',
      work_mode: group ? 'group' : 'individual',
      total_score: 100,
      allow_resubmit_count: 0,
      max_file_mb: 30,
      allowed_extensions: 'zip',
      require_preview_image: !simple,
      preview_max_count: 2,
    },
    201,
  )

  await api(request, teacher, 'PUT', `/courses/${course.id}/grade-config`, {
    daily_ratio: 0,
    final_ratio: 100,
    grade_absent_mode: 'zero',
    final_assignment_id: assignment.id,
    weights: [{ assignment_id: assignment.id, grade_weight: 0 }],
  })
  return { teacher, student, member, other, course, assignment }
}
test('学生体验：关闭窗口后重选同一文件从断点续传', async ({ page, request, context }, testInfo) => {
  const f = await fixture(request, { simple: true })
  const target = '/student/assignments/' + f.assignment.id
  await login(page, f.student, target)
  const path = testInfo.outputPath('resume.zip')
  const offset = 8 * 1024 * 1024
  const bytes = Buffer.concat([Buffer.alloc(offset, 81), Buffer.alloc(1024, 74)])
  await fs.mkdir(testInfo.outputDir, { recursive: true })
  await fs.writeFile(path, bytes)
  await page.locator('input[type=file]').setInputFiles(path)
  await page.route('**/files/*/chunk', async (route) => {
    if (
      route
        .request()
        .headers()
        ['content-range'].startsWith('bytes ' + offset + '-')
    ) {
      await page.getByRole('button', { name: '暂停', exact: true }).click()
      await route.abort()
    } else await route.continue()
  })
  await page.getByRole('button', { name: '确认提交', exact: true }).click()
  await expect(page.getByRole('button', { name: '继续上传', exact: true })).toBeVisible()
  await page.close({ runBeforeUnload: false })
  const next = await context.newPage()
  await next.goto(target)
  const sent = []
  next.on('request', (req) => {
    if (req.url().endsWith('/chunk')) sent.push(req.headers()['content-range'])
  })
  await next.locator('input[type=file]').setInputFiles(path)
  await submit(next)
  expect(sent).toEqual(['bytes ' + offset + '-' + (bytes.length - 1) + '/' + bytes.length])
  const saved = await api(
    request,
    f.student,
    'GET',
    '/assignments/' + f.assignment.id + '/my-submission',
  )
  const response = await request.get('/api' + saved.api_base + '/file', {
    headers: { Authorization: 'Bearer ' + f.student.token },
  })
  expect((await response.body()).equals(bytes)).toBe(true)
  expect(saved.submit_count).toBe(1)
  expect(
    await next.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith('chunk-upload:')),
    ),
  ).toEqual([])
})

test('学生体验：组员页面自动更新且只查询提交摘要', async ({ page, request }) => {
  const f = await fixture(request, { group: true, simple: true })
  await login(page, f.member, '/student/assignments/' + f.assignment.id)
  await expect(page.getByText('本组尚未提交。')).toBeVisible()
  await api(
    request,
    f.student,
    'POST',
    '/assignments/' + f.assignment.id + '/submit',
    { content: '组员提交', base_version: 0 },
    201,
  )
  const updated = page.waitForResponse((r) => r.url().includes('/my-submission?summary=1'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  expect(await (await updated).json()).toEqual({ status: 'submitted', submit_count: 1 })
  await expect(page.getByText('作业已提交，等待老师批改')).toBeVisible()
  await expect(page.getByText('本组尚未提交。')).toHaveCount(0)
})

test('学生体验：小屏提交、回执与历史可操作', async ({ page, request }) => {
  const f = await fixture(request, { simple: true })
  await login(page, f.student, '/student/assignments/' + f.assignment.id)
  const sizes = [1, 1.25, 1.5].map((scale) => ({
    width: Math.floor(1366 / scale),
    height: Math.floor(768 / scale),
  }))
  const check = async (target) => {
    for (const size of sizes) {
      await page.setViewportSize(size)
      await expect(target).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        .toBe(true)
      await expect(target).toBeInViewport({ ratio: 0.98 })
    }
  }
  await page.locator('input[type=file]:not([multiple])').setInputFiles({
    name: 'long'.repeat(21) + '.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('zip'),
  })
  await check(page.getByRole('button', { name: '确认提交', exact: true }))
  await page.getByRole('button', { name: '确认提交', exact: true }).click()
  const receipt = page.getByRole('dialog', { name: '提交成功' })
  await check(receipt.getByRole('button', { name: '查看提交历史' }))
  await receipt.getByRole('button', { name: '查看提交历史' }).click()
  const records = page.getByRole('dialog', { name: '提交历史' })
  await records.getByText('展开', { exact: true }).click()
  await check(records.getByRole('button', { name: '关闭', exact: true }).last())
})

test('课程助手新增功能：复制草稿、切换批改、优秀筛选、选中下载及明细表', async ({
  page,
  request,
}) => {
  const f = await fixture(request, { simple: true })
  for (const actor of [f.student, f.member])
    await api(
      request,
      actor,
      'POST',
      '/assignments/' + f.assignment.id + '/submit',
      { content: '提交', base_version: 0 },
      201,
    )
  await login(page, f.teacher, '/teacher/courses/' + f.course.id)
  const card = page.locator('.assignment-card').first()
  if (!(await card.getByRole('button', { name: '复制', exact: true }).isVisible()))
    await card.locator('.card-title').click()
  await card.getByRole('button', { name: '复制', exact: true }).click()
  const copy = page.getByRole('dialog', { name: '复制作业' })
  await expect(copy).toBeVisible()
  await copy.getByRole('button', { name: '保存为草稿' }).click()
  await expect(copy).toBeHidden()
  const list = await api(request, f.teacher, 'GET', '/courses/' + f.course.id + '/assignments')
  const draft = list.find((a) => a.status === 'draft')
  expect(draft.title).toBe(f.assignment.title)
  expect(draft.deadline).toBeNull()
  expect(draft.is_final).toBe(0)
  expect(draft.allowed_extensions).toBe('zip')
  await page.goto('/teacher/assignments/' + f.assignment.id)
  await page.locator('.el-radio-button').filter({ hasText: '待批改' }).click()
  await page.getByRole('button', { name: '评分', exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: /作业批改/ })
  await dialog.getByRole('spinbutton').fill('75')
  await dialog.getByRole('button', { name: '下一份', exact: true }).click()
  await expect(dialog).toContainText('第 2 / 2 份')
  await dialog.getByRole('button', { name: '上一份', exact: true }).click()
  await expect(dialog.getByRole('spinbutton')).toHaveValue('75')
  await dialog.getByRole('button', { name: /标记优秀/ }).click()
  await expect(dialog).toContainText('已标优秀')
  await dialog.getByRole('button', { name: '保存并下一份待批改' }).click()
  await expect(dialog).toContainText(f.member.user.username)
  await dialog.getByRole('button', { name: '关闭', exact: true }).click()
  await page.locator('.el-radio-button').filter({ hasText: '优秀' }).click()
  await expect(page.locator('.el-table__row:visible').first()).toContainText(
    f.student.user.username,
  )
  await page.locator('.el-table__row:visible .el-checkbox').first().click()
  const chosen = page.getByRole('button', { name: /一键下载选中作业/ })
  await expect(chosen).toContainText('（1）')
  const zip = page.waitForEvent('download')
  await chosen.click()
  expect((await zip).suggestedFilename()).toContain('选中作业.zip')
  await page.goto('/teacher/courses/' + f.course.id)
  await page.getByRole('tab', { name: '成绩汇总' }).click()
  await page.getByRole('button', { name: '导出成绩表', exact: true }).click()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '继续导出' }).click()
  expect((await downloading).suggestedFilename()).toContain('成绩汇总.xlsx')
})
test('课程助手新增功能：双图对比保留评分输入', async ({ page, request }) => {
  const f = await fixture(request)
  await login(page, f.student, '/student/assignments/' + f.assignment.id)
  await selectFiles(page, Buffer.from('test'))
  await page
    .locator('input[type=file][multiple]')
    .setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: await sampleDrawing(true) })
  await expect(page.getByAltText('第 2 张预览图')).toBeVisible()
  await submit(page)
  await login(page, f.teacher, '/teacher/assignments/' + f.assignment.id)
  await page.locator('.el-radio-button').filter({ hasText: '待批改' }).click()
  await page.getByRole('button', { name: '评分', exact: true }).first().click()
  const grading = page.getByRole('dialog', { name: /作业批改/ })
  await grading.getByRole('spinbutton').fill('81')
  await grading.getByRole('button', { name: '大图查看' }).click()
  const preview = page.getByRole('dialog', { name: /作业图片/ })
  await preview.locator('.el-switch').click()
  await expect(preview.locator('.comparison img')).toHaveCount(2)
  const zoom = preview.getByRole('button', { name: '放大' }).first()
  await zoom.click()
  await expect(preview.locator('.comparison img').first()).toHaveAttribute('style', /1.25/)
  await expect(preview.locator('.comparison img').last()).toHaveAttribute('style', /scale\(1\)/)
  await preview.getByRole('button', { name: 'Close this dialog' }).click()
  await expect(grading.getByRole('spinbutton')).toHaveValue('81')
})
test('课程助手新增功能：翻页保留勾选，跨页全选和切换筛选', async ({ page, request }) => {
  const f = await fixture(request, { simple: true })
  for (const actor of [f.student, f.member])
    await api(
      request,
      actor,
      'POST',
      '/assignments/' + f.assignment.id + '/submit',
      { content: '作品', base_version: 0 },
      201,
    )
  // Exercise real pagination with a two-person fixture.
  await page.route('**/assignments/*/submissions?*', async (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('page_size') !== '200') url.searchParams.set('page_size', '1')
    await route.continue({ url: url.toString() })
  })
  await login(page, f.teacher, '/teacher/assignments/' + f.assignment.id)
  await page.locator('.el-radio-button').filter({ hasText: '全部提交' }).click()
  const button = page.getByRole('button', { name: /一键下载选中作业/ })
  const row = page.locator('.el-table__row:visible').first()
  await expect(row).toContainText(f.student.user.username)
  await row.locator('.el-checkbox').click()
  await page.locator('.el-pagination .btn-next').click()
  await expect(row).toContainText(f.member.user.username)
  await expect(button).toContainText('（1）')
  await row.locator('.el-checkbox').click()
  await expect(button).toContainText('（2）')
  await page.getByText('清空选择', { exact: true }).click()
  await expect(button).toBeDisabled()
  await page.getByText('跨页全选', { exact: true }).click()
  await expect(button).toContainText('（2）')
  await page.locator('.el-radio-button').filter({ hasText: '优秀' }).click()
  await expect(button).toBeDisabled()
})
async function login(page, actor, target) {
  await page.goto('/login?redirect=' + encodeURIComponent(target))
  await page.getByPlaceholder('教师工号 / 学生学号').fill(actor.user.username)
  await page.getByPlaceholder('请输入密码').fill('123456')
  await page.getByRole('button', { name: '进入课程助手', exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname === target)
}
// Distinct test images make the preview order visible in documentation captures.
function sampleDrawing(elevation = false) {
  const drawing = elevation
    ? '<rect width="400" height="300" fill="#e3f0f6"/><path fill="#98b9a1" d="M0 214H400V300H0z"/><path fill="#faf8ec" d="M28 220V120H179V70H303V126H373V220Z"/><path fill="#b97452" d="M162 75L241 30L322 75Z"/><path stroke="#54758a" stroke-width="30" stroke-dasharray="26 9" d="M45 153H362M45 195H362M195 103H295"/>'
    : '<rect width="400" height="300" fill="#dce9cf"/><path stroke="#fff" stroke-width="19" fill="none" d="M20 0V268H377V0M116 268V214H278V44H120"/><path fill="#86c4d8" d="M0 14Q171 54 218 12T400 34V0H0Z"/><path fill="#d5ad85" stroke="#705747" stroke-width="3" d="M62 71H242V116H108V185H62Z M149 148H241V191H149Z M309 72H350V220H309Z"/><path stroke="#77a478" stroke-width="24" stroke-linecap="round" stroke-dasharray="1 32" d="M60 238H340M48 46H308"/>'
  return sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">' + drawing + '</svg>',
    ),
  )
    .png()
    .toBuffer()
}
async function selectFiles(page, content) {
  // Real file inputs trigger FileDropZone and PreviewImagePicker change handlers.
  await page.locator('input[type=file]:not([multiple])').setInputFiles({
    name: 'answer.zip',
    mimeType: 'application/zip',
    buffer: content,
  })
  await page.locator('input[type=file][multiple]').setInputFiles({
    name: 'preview.png',
    mimeType: 'image/png',
    buffer: process.env.UPLOAD_SCREENSHOTS ? await sampleDrawing() : png,
  })
  await expect(page.getByAltText('第 1 张预览图')).toBeVisible()
  await expect
    .poll(() =>
      page.getByAltText('第 1 张预览图').evaluate((img) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true)
}
async function submit(page) {
  const edit = page.getByRole('button', {
    name: /^(修改提交|修改并重新提交)$/,
  })
  if (await edit.isVisible()) await edit.click()
  await page
    .getByRole('button', {
      name: /^(确认提交|确认提交修改|确认重新提交|仍要迟交)$/,
    })
    .click()
  const confirm = page.getByRole('button', {
    name: /^(确认替换|仍要提交)$/,
  })
  const receipt = page.getByRole('dialog', { name: '提交成功', exact: true })
  await confirm.or(receipt).first().waitFor()
  if (await confirm.isVisible()) await confirm.click()
  await expect(receipt).toContainText(/准时提交|迟交/)
  await expect(receipt).not.toContainText('回执编号')
  await receipt.getByRole('button', { name: 'Close this dialog' }).click()
}

async function setLateOnly(page, checked) {
  const checkbox = page.getByRole('checkbox', { name: '只看迟交' })
  if ((await checkbox.isChecked()) !== checked)
    await page.locator('.el-checkbox').filter({ hasText: '只看迟交' }).click()
  if (checked) await expect(checkbox).toBeChecked()
  else await expect(checkbox).not.toBeChecked()
}

async function expectSubmissionCount(page, count) {
  await page.getByRole('button', { name: '提交历史', exact: true }).click()
  const history = page.getByRole('dialog', {
    name: '提交历史',
    exact: true,
  })
  await expect(history.locator('article')).toHaveCount(count)
  await expect(history.locator('article').first()).toContainText(new RegExp(`第\\s*${count}\\s*次`))
  await history.getByRole('button', { name: 'Close this dialog' }).click()
}

test('01 师生登录、角色分流与课程隔离', { tag: '@core' }, async ({ browser, request, baseURL }) => {
  const f = await fixture(request, { simple: true })
  const privateCourse = await api(
    request,
    f.teacher,
    'POST',
    '/courses',
    { name: '教师专有课程' },
    201,
  )
  const tc = await browser.newContext({ baseURL })
  const sc = await browser.newContext({ baseURL })
  try {
    const teacher = await tc.newPage()
    const student = await sc.newPage()
    await login(teacher, f.teacher, '/teacher/courses')
    await expect(teacher.getByText(privateCourse.name, { exact: true })).toBeVisible()
    await login(student, f.student, '/student/courses')
    await expect(student.getByText(f.course.name, { exact: true })).toBeVisible()
    await expect(student.getByText(privateCourse.name, { exact: true })).toHaveCount(0)
    await student.goto('/teacher/courses')
    await expect(student).toHaveURL('/student/courses')
    await student.goto('/student/courses/' + privateCourse.id)
    await expect(student.getByRole('button', { name: '重试', exact: true })).toBeVisible()
    await expect(
      student.getByRole('heading', { name: privateCourse.name, exact: true }),
    ).toHaveCount(0)
  } finally {
    await Promise.all([tc.close(), sc.close()])
  }
})

test('02 课程 A/B 慢响应、失败、重试与旧数据隔离', { tag: '@core' }, async ({ page, request }) => {
  const f = await fixture(request, { simple: true })
  const courseB = await api(request, f.teacher, 'POST', '/courses', { name: '慢响应课程 B' }, 201)
  await api(
    request,
    f.teacher,
    'POST',
    `/courses/${courseB.id}/students`,
    {
      name: f.student.user.name,
      username: f.student.user.username,
    },
    201,
  )
  const pathA = `/student/courses/${f.course.id}`
  const pathB = `/student/courses/${courseB.id}`
  const aSlow = Promise.withResolvers()
  const aRequested = Promise.withResolvers()
  const bSlow = Promise.withResolvers()
  const bRequested = Promise.withResolvers()
  await login(page, f.student, pathA)
  await expect(page.getByRole('heading', { name: f.course.name, exact: true })).toBeVisible()
  await expect(page.getByText(f.assignment.title, { exact: true }).first()).toBeVisible()
  // Use the real router to change the route parameter without remounting the app.
  const navigate = (path) =>
    page.evaluate(
      (target) =>
        document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(target),
      path,
    )
  await page.route(
    `**/api/courses/${f.course.id}/assignments`,
    async (route) => {
      const response = await route.fetch()
      aRequested.resolve()
      await aSlow.promise
      await route.fulfill({ response }).catch(() => {})
    },
    { times: 1 },
  )
  await page.route(
    `**/api/courses/${courseB.id}/assignments`,
    async (route) => {
      bRequested.resolve()
      await bSlow.promise
      await route.fulfill({ status: 503, json: { message: '测试：B 暂时失败' } })
    },
    { times: 1 },
  )
  try {
    // A -> B first verifies that already visible A is reset, then deliberately starts a late A before retrying B.
    await navigate(pathB)
    await bRequested.promise
    await expect(page.getByText(f.assignment.title, { exact: true })).toHaveCount(0)
    bSlow.resolve()
    const retry = page.getByRole('button', { name: '重试', exact: true })
    await expect(retry).toBeVisible()
    await expect(page.getByRole('tab', { name: '作业', exact: true })).toHaveCount(0)
    await retry.click()
    await expect(page.getByRole('heading', { name: courseB.name, exact: true })).toBeVisible()
    await navigate(pathA)
    await aRequested.promise
    await navigate(pathB)
    await expect(page.getByRole('heading', { name: courseB.name, exact: true })).toBeVisible()
    aSlow.resolve()
    await expect(page.getByText(f.assignment.title, { exact: true })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: '作业', exact: true })).toBeVisible()
  } finally {
    aSlow.resolve()
    bSlow.resolve()
  }
})

test('03 通知展开后刷新修订，正文失败可在原位重试', { tag: '@core' }, async ({ page, request }) => {
  const f = await fixture(request, { simple: true })
  const firstText = '通知第一版全文'
  const newText = '更新的正文在摘要之外才出现'
  const notice = await api(
    request,
    f.teacher,
    'POST',
    `/courses/${f.course.id}/notices`,
    {
      title: '阶段成果通知',
      content: firstText,
      status: 'published',
    },
    201,
  )
  await page.clock.install()
  await login(page, f.student, `/student/courses/${f.course.id}`)
  const tab = page.getByRole('tab', { name: /^通知/ })
  await tab.click()
  const header = page.getByRole('button', { name: /阶段成果通知/ })
  await header.focus()
  await page.keyboard.press('Enter')
  await expect(header).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.notice-card .card-body')).toContainText(firstText)
  await api(request, f.teacher, 'PUT', `/notices/${notice.id}`, {
    content: '甲'.repeat(180) + newText,
  })
  const read = page.waitForRequest(
    (req) =>
      req.method() === 'POST' &&
      new URL(req.url()).pathname.endsWith(`/notices/${notice.id}/read`) &&
      req.postDataJSON()?.revision === 2,
  )
  await page.route(
    `**/api/notices/${notice.id}`,
    (route) => route.fulfill({ status: 503, json: { message: '测试：临时无法获取正文' } }),
    { times: 1 },
  )
  await page.clock.fastForward(60_001)
  await expect(page.getByRole('alert')).toContainText('正文加载失败')
  await expect(header).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('button', { name: '重试', exact: true }).click()
  await expect(page.locator('.notice-card .card-body')).toContainText(newText)
  await read
  await expect
    .poll(
      async () =>
        (await api(request, f.teacher, 'GET', `/notices/${notice.id}/readers`)).find(
          (row) => row.username === f.student.user.username,
        )?.last_seen_revision,
    )
    .toBe(2)
})

test(
  '05 小组待办处理与组员、指定提交人操作隔离',
  { tag: '@core' },
  async ({ browser, page, request, baseURL }) => {
    let guest
    const f = await fixture(request, {
      group: true,
      simple: true,
      onOpen: async ({ teacher, student, course, group }) => {
        const username = 'invite-' + course.id + '-' + Date.now()
        await api(
          request,
          teacher,
          'POST',
          `/courses/${course.id}/students`,
          { username, name: '被邀请学生' },
          201,
        )
        guest = await loginActor(request, username)
        await api(request, student, 'POST', `/courses/${course.id}/group-formation`, {
          action: 'invite',
          group_id: group.id,
          student_id: guest.user.id,
        })
        await login(page, guest, `/student/courses/${course.id}`)
        await page.getByRole('tab', { name: '小组（1）', exact: true }).click()
        await page.getByRole('button', { name: '同意', exact: true }).click()
        await expect(page.getByRole('tab', { name: '小组', exact: true })).toBeVisible()
      },
    })
    await page.goto(`/student/assignments/${f.assignment.id}`)
    await expect(page.getByText(/本组指定提交人/)).toBeVisible()
    await expect(page.locator('input[type=file]')).toHaveCount(0)
    const leaderContext = await browser.newContext({ baseURL })
    try {
      const leader = await leaderContext.newPage()
      await login(leader, f.student, `/student/assignments/${f.assignment.id}`)
      await expect(leader.getByText(/你可以代表本组提交。/)).toBeVisible()
      await expect(leader.locator('input[type=file]:not([multiple])')).toHaveCount(1)
    } finally {
      await leaderContext.close()
    }
  },
)

test(
  '06 个人原文件和预览提交、回执历史及原件完整性',
  { tag: '@core' },
  async ({ page, request }) => {
    const f = await fixture(request)
    await login(page, f.student, `/student/assignments/${f.assignment.id}`)
    await expect(page.getByRole('button', { name: '确认提交', exact: true })).toBeDisabled()
    const original = Buffer.from('core original archive bytes')
    await selectFiles(page, original)
    await submit(page)
    const saved = await api(
      request,
      f.student,
      'GET',
      `/assignments/${f.assignment.id}/my-submission`,
    )
    const file = await request.get('/api' + saved.api_base + '/file', {
      headers: { Authorization: 'Bearer ' + f.student.token },
    })
    expect(file.status()).toBe(200)
    expect(await file.body()).toEqual(original)
    expect(saved.submit_count).toBe(1)
    await page.reload()
    await expectSubmissionCount(page, 1)
  },
)

test(
  '08 老师退回重交后评分，页面及 Excel 一致含舍入边界',
  { tag: '@core' },
  async ({ browser, page: student, request, baseURL }, testInfo) => {
    const f = await fixture(request, { simple: true })
    const studentUrl = `/student/assignments/${f.assignment.id}`
    const teacherContext = await browser.newContext({ baseURL })
    try {
      const teacher = await teacherContext.newPage()
      await login(student, f.student, studentUrl)
      const upload = (name) =>
        student.locator('input[type=file]:not([multiple])').setInputFiles({
          name: name + '.zip',
          mimeType: 'application/zip',
          buffer: Buffer.from(name),
        })
      await upload('original')
      await submit(student)
      await login(teacher, f.teacher, `/teacher/assignments/${f.assignment.id}`)
      await teacher.locator('.el-radio-button').filter({ hasText: '待批改' }).click()
      const row = teacher
        .locator('.el-table__body-wrapper .el-table__row:visible')
        .filter({ hasText: f.student.user.username })
      await row.getByRole('button', { name: '评分', exact: true }).click()
      const grading = teacher.getByRole('dialog', { name: /作业批改 ·/ })
      await grading.getByRole('button', { name: '退回重做', exact: true }).click()
      await grading.locator('textarea').fill('请补充分析')
      await grading.getByRole('button', { name: '确认退回', exact: true }).click()
      await teacher
        .getByRole('dialog', { name: '确认退回作业' })
        .getByRole('button', { name: '确认退回', exact: true })
        .click()
      await expect(grading).not.toBeVisible()
      await student.reload()
      await expect(student.getByText('请补充分析', { exact: true })).toBeVisible()
      await student.getByRole('button', { name: '修改并重新提交', exact: true }).click()
      await upload('revised')
      await submit(student)
      await expectSubmissionCount(student, 2)
      await teacher.reload()
      await teacher.locator('.el-radio-button').filter({ hasText: '待批改' }).click()
      await row.getByRole('button', { name: '评分', exact: true }).click()
      await grading.getByRole('spinbutton').fill('76')
      await grading.locator('textarea').fill('重交后通过')
      await grading.getByRole('button', { name: '保存评分', exact: true }).click()
      await expect(grading).not.toBeVisible()
      await student.reload()
      await expect(student.getByText('重交后通过', { exact: true })).toBeVisible()
      await expect(student.getByText('76', { exact: true })).toHaveCount(0)
      const rounding = await api(
        request,
        f.member,
        'POST',
        `/assignments/${f.assignment.id}/submit`,
        {
          content: '舍入边界样本',
          base_version: 0,
        },
        201,
      )
      await api(request, f.teacher, 'POST', `/assignments/${f.assignment.id}/grade`, {
        score: 2.55,
        comment: '',
        id: rounding.id,
        kind: 'individual',
      })
      await teacher.goto(`/teacher/courses/${f.course.id}`)
      await teacher.getByRole('tab', { name: '成绩汇总' }).click()
      const rows = teacher.locator('.el-table__row:visible')
      await expect(
        rows.filter({ hasText: f.student.user.username }).locator('td').last(),
      ).toHaveText('76.0')
      await expect(
        rows.filter({ hasText: f.member.user.username }).locator('td').last(),
      ).toHaveText('2.6')
      const downloading = teacher.waitForEvent('download')
      await teacher.getByRole('button', { name: '导出成绩表', exact: true }).click()
      await teacher.getByRole('button', { name: '继续导出', exact: true }).click()
      const file = testInfo.outputPath('summary-regraded.xlsx')
      await (await downloading).saveAs(file)
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(await fs.readFile(file))
      const exported = workbook.getWorksheet('成绩汇总').getSheetValues().slice(2)
      expect(exported.find((item) => item[2] === f.student.user.username)[5]).toBe(76)
      expect(exported.find((item) => item[2] === f.member.user.username)[5]).toBe(2.6)
      await teacher.screenshot({
        path: testInfo.outputPath('summary-regraded.png'),
        fullPage: true,
      })
    } finally {
      await teacherContext.close()
    }
  },
)

test('小组评分共享、学生反馈隔离、汇总改分与导出截图', async ({
  browser,
  request,
  baseURL,
}, testInfo) => {
  const group = true
  test.setTimeout(120_000)
  const f = await fixture(request, { group })
  await api(request, f.teacher, 'PUT', `/assignments/${f.assignment.id}`, {
    deadline: '2020-01-01 00:00:00',
  })
  const studentContext = await browser.newContext({ baseURL })
  const teacherContext = await browser.newContext({ baseURL })
  const student = await studentContext.newPage(),
    teacher = await teacherContext.newPage()
  const errors = []
  for (const page of [student, teacher]) page.on('pageerror', (e) => errors.push(e.message))
  async function expectCategories(submitted, returned, graded) {
    for (const [label, count] of [
      ['未交', group ? 1 : 2],
      ['待批改', submitted],
      ['已退回', returned],
      ['已经评分', graded],
    ])
      await expect(
        teacher.locator('.el-radio-button').filter({ hasText: `${label}（${count}）` }),
      ).toHaveCount(1)
  }
  try {
    await login(student, f.student, `/student/assignments/${f.assignment.id}`)
    await expect(student.getByRole('button', { name: /^(确认提交|仍要迟交)$/ })).toBeDisabled()
    await student.locator('input[type=file]:not([multiple])').setInputFiles({
      name: 'bad.exe',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('bad'),
    })
    await expect(student.locator('.choice-error')).toContainText('请选择以下格式的文件：.zip')
    const original = Buffer.concat([Buffer.alloc(8 * 1024 * 1024, 65), Buffer.from('browser-tail')])
    await selectFiles(student, original)
    await submit(student)
    const saved = await api(
      request,
      f.student,
      'GET',
      `/assignments/${f.assignment.id}/my-submission`,
    )
    expect(saved.submit_count).toBe(1)
    const file = await request.get('/api' + saved.api_base + '/file', {
      headers: { Authorization: 'Bearer ' + f.student.token },
    })
    expect(file.status()).toBe(200)
    expect((await file.body()).equals(original)).toBe(true)
    await student.reload()
    await expect(student.getByRole('button', { name: '修改提交', exact: true })).toBeDisabled()
    await expectSubmissionCount(student, 1)

    await login(teacher, f.teacher, `/teacher/assignments/${f.assignment.id}`)
    await expectCategories(1, 0, 0)
    await teacher.locator('.el-radio-button').filter({ hasText: '待批改' }).click()
    const row = teacher
      .locator('.el-table__body-wrapper .el-table__row:visible')
      .filter({ hasText: group ? '浏览器小组' : f.student.user.username })
    await setLateOnly(teacher, true)
    await expect(row).toBeVisible()
    await setLateOnly(teacher, false)
    await row.getByRole('button', { name: '评分', exact: true }).click()
    const grading = teacher.getByRole('dialog', { name: /作业批改 ·/ })
    await expect(grading.locator('.preview-gallery-stage img')).toBeVisible()
    await expect
      .poll(() =>
        grading
          .locator('.preview-gallery-stage img')
          .evaluate((image) => image.complete && image.naturalWidth > 0),
      )
      .toBe(true)
    await grading.getByRole('spinbutton').fill('88')
    await grading.locator('textarea').fill('教师评语 browser')
    await grading.getByRole('button', { name: '保存评分', exact: true }).click()
    await expect(grading).not.toBeVisible()
    await expectCategories(0, 0, 1)
    await teacher.locator('.el-radio-button').filter({ hasText: '已经评分' }).click()
    await expect(row).toContainText('已评分')
    const safe = await api(
      request,
      f.student,
      'GET',
      `/assignments/${f.assignment.id}/my-submission`,
    )
    expect(safe).not.toHaveProperty('score')
    expect(safe.comment).toBe('教师评语 browser')
    await student.reload()
    await expect(student.getByText('老师已完成批改')).toBeVisible()
    await expect(student.getByText('教师评语 browser')).toBeVisible()
    await expect(student.getByText('88', { exact: true })).toHaveCount(0)

    await teacher.goto(`/teacher/courses/${f.course.id}`)
    await teacher.getByRole('tab', { name: '成绩汇总' }).click()
    const summaryRow = teacher
      .locator('.el-table__body-wrapper .el-table__row:visible')
      .filter({ hasText: f.student.user.username })
    await expect(summaryRow.locator('td').last()).toHaveText('88.0')
    await summaryRow.getByRole('button', { name: /^\d+\.\d$/ }).click()
    const summaryGrading = teacher.getByRole('dialog', {
      name: /作业批改 ·/,
    })
    await summaryGrading.getByRole('button', { name: '修改评分', exact: true }).click()
    await summaryGrading.getByRole('spinbutton').fill('90')
    await summaryGrading.getByRole('button', { name: '保存评分', exact: true }).click()
    await expect(summaryRow.locator('td').last()).toHaveText('90.0')
    await summaryRow.getByRole('button', { name: /^\d+\.\d$/ }).click()
    await summaryGrading.getByRole('button', { name: '修改评分', exact: true }).click()
    await expect(summaryGrading.getByRole('spinbutton')).toHaveValue('90')
    await summaryGrading.locator('textarea').fill('仅修改评语 browser')
    await summaryGrading.getByRole('button', { name: '保存评分', exact: true }).click()
    await expect(summaryRow.locator('td').last()).toHaveText('90.0')
    await teacher.reload()
    await teacher.getByRole('tab', { name: '成绩汇总' }).click()
    await summaryRow.getByRole('button', { name: /^\d+\.\d$/ }).click()
    await expect(summaryGrading).toContainText('仅修改评语 browser')
    await summaryGrading.getByRole('button', { name: '关闭', exact: true }).click()
    await teacher.screenshot({
      path: testInfo.outputPath('summary.png'),
      fullPage: true,
    })
    const downloading = teacher.waitForEvent('download')
    await teacher.getByRole('button', { name: '导出成绩表', exact: true }).click()
    await teacher.getByRole('button', { name: '继续导出', exact: true }).click()
    const download = await downloading
    expect(download.suggestedFilename()).toBe(f.course.name + '-成绩汇总.xlsx')
    const filename = testInfo.outputPath('summary.xlsx')
    await download.saveAs(filename)
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(await fs.readFile(filename))
    const rows = book.getWorksheet('成绩汇总').getSheetValues().slice(2)
    expect(rows.find((r) => r[2] === f.student.user.username)[5]).toBe(90)
    if (group) expect(rows.find((r) => r[2] === f.member.user.username)[5]).toBe(90)

    expect(errors).toEqual([])
  } finally {
    await studentContext.close()
    await teacherContext.close()
  }
})

test('教师分类：只看迟交排除正常提交，切换后恢复全部待批改', async ({ page, request }) => {
  const f = await fixture(request, { simple: true })
  await api(
    request,
    f.student,
    'POST',
    `/assignments/${f.assignment.id}/submit`,
    {
      content: '按时提交',
      base_version: 0,
    },
    201,
  )
  await api(request, f.teacher, 'PUT', `/assignments/${f.assignment.id}`, {
    deadline: '2020-01-01 00:00:00',
  })
  await api(
    request,
    f.member,
    'POST',
    `/assignments/${f.assignment.id}/submit`,
    {
      content: '迟交答案',
      base_version: 0,
    },
    201,
  )
  await login(page, f.teacher, `/teacher/assignments/${f.assignment.id}`)
  await page.locator('.el-radio-button').filter({ hasText: '待批改（2）' }).click()
  const rows = page.locator('.el-table__body-wrapper .el-table__row:visible')
  await expect(rows).toHaveCount(2)
  await setLateOnly(page, true)
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText(f.member.user.username)
  await setLateOnly(page, false)
  await expect(rows).toHaveCount(2)
  await page.locator('.el-radio-button').filter({ hasText: '未交（1）' }).click()
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText(f.other.user.username)
})

test('文件提交：首片真实落盘后点击暂停，继续上传从服务器断点恢复', async ({ page, request }) => {
  const f = await fixture(request)
  const size = 8 * 1024 * 1024
  const bytes = Buffer.concat([Buffer.alloc(size, 67), Buffer.alloc(2 * 1024 * 1024, 68)])
  const shots = process.env.UPLOAD_SCREENSHOTS
  if (shots) await page.setViewportSize({ width: 1440, height: 1600 })
  const capture = async (name) => {
    if (!shots) return
    await page.mouse.move(1, 1)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page
      .locator('aside.panel')
      .filter({ hasText: '提交作业' })
      .screenshot({
        path: shots + '/005-upload-' + name + '.png',
        animations: 'disabled',
      })
  }
  await login(page, f.student, `/student/assignments/${f.assignment.id}`)
  await selectFiles(page, bytes)
  let paused = false,
    sessionId
  const sent = []
  // Delay the second source request only. All responses and persisted bytes come from the real API.
  await page.route('**/upload-sessions/*/files/*/chunk', async (route) => {
    const range = route.request().headers()['content-range']
    sessionId = route
      .request()
      .url()
      .match(/upload-sessions\/([^/]+)/)[1]
    if (!paused && range.startsWith(`bytes ${size}-`)) {
      paused = true
      await capture('progress')
      await page.getByRole('button', { name: '暂停', exact: true }).click()
      await route.abort('aborted')
      return
    }
    if (range.endsWith('/' + bytes.length)) sent.push(range)
    await route.continue()
  })
  await page.getByRole('button', { name: '确认提交', exact: true }).click()
  await expect(page.getByRole('button', { name: '继续上传', exact: true })).toBeVisible()
  await capture('paused')
  const session = await api(request, f.student, 'GET', '/upload-sessions/' + sessionId)
  expect(session.files.find((file) => file.file_role === 'source').uploaded_bytes).toBe(size)
  expect(
    await api(request, f.student, 'GET', `/assignments/${f.assignment.id}/my-submission`),
  ).toBeNull()
  await page.getByRole('button', { name: '继续上传', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '提交成功', exact: true })).toBeVisible()
  expect(sent).toEqual([
    `bytes 0-${size - 1}/${bytes.length}`,
    `bytes ${size}-${bytes.length - 1}/${bytes.length}`,
  ])
  const saved = await api(
    request,
    f.student,
    'GET',
    `/assignments/${f.assignment.id}/my-submission`,
  )
  expect(saved.submit_count).toBe(1)
  const downloaded = await request.get('/api' + saved.api_base + '/file', {
    headers: { Authorization: 'Bearer ' + f.student.token },
  })
  expect((await downloaded.body()).equals(bytes)).toBe(true)
  expect((await api(request, f.student, 'GET', saved.api_base + '/receipts')).length).toBe(1)
})

test('文件与必答题：空答案、真实断网失败、刷新恢复草稿、重试后只生成一张回执', async ({
  page,
  context,
  request,
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const f = await fixture(request, { simple: true, question: true })
  await login(page, f.student, `/student/assignments/${f.assignment.id}`)
  await expect(page.getByRole('button', { name: '确认提交', exact: true })).toBeDisabled()
  const choose = () =>
    page
      .locator('input[type=file]:not([multiple])')
      .setInputFiles({ name: 'work.zip', mimeType: 'application/zip', buffer: png })
  await choose()
  await page.getByLabel('第1题答案').fill('浏览器在线作答，断网草稿必须保留')
  await context.setOffline(true)
  await page.getByRole('button', { name: '确认提交', exact: true }).click()
  const submissionError = page.locator('.el-alert').filter({ hasText: '提交未完成' })
  await expect(submissionError).toContainText('网络连接中断')
  await expect(submissionError).toContainText('问题编号')
  await expect(submissionError.getByRole('button', { name: '按当前内容重试' })).toBeVisible()
  await context.setOffline(false)
  await page.reload()
  await expect(page.getByLabel('第1题答案')).toHaveValue('浏览器在线作答，断网草稿必须保留')
  await choose()
  await submit(page)
  const saved = await api(
    request,
    f.student,
    'GET',
    '/assignments/' + f.assignment.id + '/my-submission',
  )
  expect(saved.answer_values.legacy).toBe('浏览器在线作答，断网草稿必须保留')
  expect(saved.submit_count).toBe(1)
  expect((await api(request, f.student, 'GET', saved.api_base + '/receipts')).length).toBe(1)
  await page.goto('/teacher/courses')
  await expect(page).toHaveURL(/\/student\/courses$/)
  expect(errors).toEqual([])
})

test('图片票据、已评分预览和汇总原图失败重试', async ({ page, request }, testInfo) => {
  const f = await fixture(request)
  const uploaded = await request.post(`/api/assignments/${f.assignment.id}/submit`, {
    headers: { Authorization: 'Bearer ' + f.student.token },
    multipart: {
      base_version: '0',
      file: {
        name: 'answer.zip',
        mimeType: 'application/zip',
        buffer: Buffer.from('compat'),
      },
      previews: { name: 'preview.png', mimeType: 'image/png', buffer: png },
    },
  })
  expect(uploaded.status()).toBe(201)
  const saved = await uploaded.json()
  let blocked = false,
    failedOriginalRequests = 0
  await page.route('**/api/preview-files/*', (route) => {
    const thumbnail = new URL(route.request().url()).searchParams.get('mode') === 'thumbnail'
    if (!blocked || thumbnail) return route.continue()
    failedOriginalRequests++
    return route.fulfill({
      status: 404,
      json: { message: '预览图文件不存在' },
    })
  })
  await login(page, f.teacher, `/teacher/assignments/${f.assignment.id}`)
  await page.locator('.el-radio-button').filter({ hasText: '待批改' }).click()
  const row = page.locator('.el-table__row:visible').filter({ hasText: f.student.user.username })
  await row.locator('.submission-preview').click()
  let dialog = page.getByRole('dialog', { name: /作业图片/ })
  await expect
    .poll(() =>
      dialog
        .locator('.preview-gallery-stage img')
        .evaluate((image) => image.complete && image.naturalWidth > 0),
    )
    .toBe(true)
  await dialog.getByRole('button', { name: 'Close this dialog' }).click()
  await row.getByRole('button', { name: '评分', exact: true }).click()
  const grading = page.getByRole('dialog', { name: /作业批改/ })
  await expect(grading.locator('.preview-gallery-stage img')).toBeVisible()
  await grading.getByRole('spinbutton').fill('85')
  await grading.getByRole('button', { name: '保存评分', exact: true }).click()
  await page.locator('.el-radio-button').filter({ hasText: '已经评分' }).click()
  await row.locator('.submission-preview').click()
  dialog = page.getByRole('dialog', { name: /作业图片/ })
  await expect(dialog.locator('.preview-gallery-stage img')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close this dialog' }).click()
  await page.goto(`/teacher/courses/${f.course.id}`)
  await page.getByRole('tab', { name: '成绩汇总' }).click()
  const summaryRow = page
    .locator('.el-table__row:visible')
    .filter({ hasText: f.student.user.username })
  await summaryRow.getByRole('button', { name: /^\d+\.\d$/ }).click()
  await expect(grading.locator('.preview-gallery-stage img')).toBeVisible()
  await grading.getByRole('button', { name: '关闭', exact: true }).click()
  blocked = true
  // Reload clears the in-memory image cache so the failure actually reaches the network.
  await page.reload()
  await page.getByRole('tab', { name: '成绩汇总' }).click()
  await summaryRow.locator('.submission-preview').click()
  dialog = page.getByRole('dialog', {
    name: new RegExp(f.student.user.name + ' · 浏览器作业'),
  })
  await expect(dialog.getByRole('status')).toContainText('原图加载失败：图片文件不存在')
  await expect(dialog.locator('.preview-gallery-stage img')).toBeVisible()
  await expect(dialog.getByRole('button', { name: '放大', exact: true })).toBeDisabled()
  expect(failedOriginalRequests).toBeGreaterThan(0)
  blocked = false
  await dialog.getByRole('button', { name: '重试原图' }).click()
  await expect(dialog.locator('.preview-gallery-stage img')).toBeVisible()
  await expect(dialog.getByRole('button', { name: '放大', exact: true })).toBeEnabled()
  await page.screenshot({
    path: testInfo.outputPath('compatible-image-gallery.png'),
    fullPage: true,
  })
  const rows = await api(
    request,
    f.teacher,
    'GET',
    `/assignments/${f.assignment.id}/submissions?status=graded`,
  )
  const actual = rows.rows.find((row) => row.id === saved.id)
  expect(actual.score).toBe(85)
  expect(actual.submit_count).toBe(1)
})

test('教师资料通过界面分片上传，编辑说明与下载字节一致', async ({ page, request }) => {
  const f = await fixture(request)
  const bytes = Buffer.from('material-upload-ui-integrity')
  await login(page, f.teacher, `/teacher/courses/${f.course.id}`)
  await page.getByRole('tab', { name: '学习资料' }).click()
  await page.getByRole('button', { name: '上传资料', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: '上传资料', exact: true })
  await dialog.locator('input.el-input__inner').fill('公共建筑设计参考资料')
  await captureUploadUI(dialog.locator('.el-dialog'), '009-material-upload')
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name: '设计说明.txt', mimeType: 'text/plain', buffer: bytes })
  await expect(dialog).toContainText('已选择资料文件')
  await captureUploadUI(dialog.locator('.el-dialog'), '009-material-selected')
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  const row = page.locator('.el-table__row:visible').filter({ hasText: '公共建筑设计参考资料' })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: '编辑', exact: true }).click()
  dialog = page.getByRole('dialog', { name: '编辑资料', exact: true })
  await expect(dialog).toContainText('当前资料文件')
  await captureUploadUI(dialog.locator('.el-dialog'), '009-material-existing')
  const pick = page.waitForEvent('filechooser')
  await dialog.getByText('替换文件', { exact: true }).click()
  await (
    await pick
  ).setFiles({ name: '修订版.txt', mimeType: 'text/plain', buffer: Buffer.from('replacement') })
  await expect(dialog).toContainText('保存后将替换')
  await captureUploadUI(dialog.locator('.el-dialog'), '009-material-replace')
  await dialog.getByText('取消替换', { exact: true }).click()
  await expect(dialog).toContainText('设计说明.txt')
  await dialog.locator('textarea').fill('仅改说明，不替换文件')
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  const materials = await api(request, f.student, 'GET', `/courses/${f.course.id}/materials`)
  expect(materials).toHaveLength(1)
  expect(materials[0].description).toBe('仅改说明，不替换文件')
  const download = await request.get(`/api/materials/${materials[0].id}/file`, {
    headers: { Authorization: 'Bearer ' + f.student.token },
  })
  expect(download.status()).toBe(200)
  expect(await download.body()).toEqual(bytes)
})

test('资料排序持久保存与成员选择器：选择成员、成员冲突和组长移除', async ({
  page,
  request,
}, testInfo) => {
  const f = await fixture(request)
  for (const title of ['资料甲', '资料乙']) {
    expect(
      (
        await request.post(`/api/courses/${f.course.id}/materials`, {
          headers: { Authorization: 'Bearer ' + f.teacher.token },
          multipart: {
            title,
            file: {
              name: 'notes.txt',
              mimeType: 'text/plain',
              buffer: Buffer.from(title),
            },
          },
        })
      ).status(),
    ).toBe(201)
  }
  await login(page, f.teacher, `/teacher/courses/${f.course.id}`)
  await page.getByRole('tab', { name: '学习资料' }).click()
  await page
    .locator('.el-table__row:visible')
    .filter({ hasText: '资料乙' })
    .getByRole('button', { name: '下移', exact: true })
    .click()
  await expect(page.locator('.el-table__row:visible').first()).toContainText('资料甲')
  await page.reload()
  await page.getByRole('tab', { name: '学习资料' }).click()
  await expect(page.locator('.el-table__row:visible').first()).toContainText('资料甲')
  const list = await api(request, f.student, 'GET', `/courses/${f.course.id}/materials`)
  expect(list.map((row) => row.title)).toEqual(['资料甲', '资料乙'])
  await page.getByRole('tab', { name: '分组', exact: true }).click()
  await page.getByRole('button', { name: '创建小组' }).click()
  let dialog = page.getByRole('dialog', { name: '课程分组', exact: true })
  await dialog.getByRole('textbox', { name: '组名（可选）' }).fill('验收一组')
  for (const { username } of [f.student.user, f.member.user]) {
    await dialog.locator('.member-candidates label').filter({ hasText: username }).click()
    await expect(dialog.getByRole('checkbox', { name: new RegExp(username) })).toBeChecked()
  }
  await expect(dialog.locator('.member-selected')).toContainText('已选 2 人')
  await dialog.locator('.el-select').click()
  await page
    .getByRole('option', {
      name: `leader（${f.student.user.username}）`,
      exact: true,
    })
    .click()
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  await page
    .locator('.group-card')
    .filter({ hasText: '验收一组' })
    .getByRole('button', { name: '编辑', exact: true })
    .click()
  dialog = page.getByRole('dialog', { name: '课程分组', exact: true })
  await dialog.getByRole('button', { name: '移除 leader' }).click()
  await expect(dialog.getByText('请选择组长', { exact: true })).toBeVisible()
  await expect(dialog.locator('.member-selected')).toContainText('已选 1 人')
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await page.getByRole('button', { name: '创建小组' }).click()
  dialog = page.getByRole('dialog', { name: '课程分组', exact: true })
  await expect(
    dialog.getByRole('checkbox', { name: new RegExp(f.student.user.username) }),
  ).toBeDisabled()
  await expect(dialog.locator('.member-candidates')).toContainText('验收一组')
  await page.screenshot({
    path: testInfo.outputPath('group-picker.png'),
    fullPage: true,
  })
})

for (const teacher of [false, true]) {
  test(
    (teacher ? '教师资料' : '学生作业') + '中断后重新上传保留文件并只保存一次',
    async ({ page, request }) => {
      test.setTimeout(100000)
      if (!teacher) await page.setViewportSize({ width: 1440, height: 1600 })
      const f = await fixture(request)
      const bytes = Buffer.alloc(10 * 1024 * 1024, 65)
      const ids = new Set()
      let failures = 0
      await page.route('**/upload-sessions/*/files/*/chunk', async (route) => {
        const req = route.request()
        ids.add(req.url().split('/upload-sessions/')[1].split('/')[0])
        if (ids.size === 1 && req.headers()['content-range'].startsWith('bytes 8388608-')) {
          failures++
          return route.fulfill({ status: 408, json: { code: 'UPLOAD_CHUNK_IDLE_TIMEOUT' } })
        }
        await route.continue()
      })
      let panel
      if (teacher) {
        await login(page, f.teacher, '/teacher/courses/' + f.course.id)
        await page.getByRole('tab', { name: '学习资料' }).click()
        await page.getByRole('button', { name: '上传资料', exact: true }).click()
        panel = page.getByRole('dialog', { name: '上传资料' })
        await panel.locator('input.el-input__inner').fill('公共建筑设计案例')
        await panel.locator('textarea').fill('第三章  建筑空间与交通组织')
        await panel
          .locator('input[type=file]')
          .setInputFiles({ name: '建筑设计案例.zip', mimeType: 'application/zip', buffer: bytes })
        await panel.getByRole('button', { name: '保存', exact: true }).click()
      } else {
        await login(page, f.student, '/student/assignments/' + f.assignment.id)
        await selectFiles(page, bytes)
        panel = page.locator('aside.panel').filter({ hasText: '提交作业' })
        await page.getByRole('button', { name: '确认提交', exact: true }).click()
      }
      const restart = page.getByRole('button', { name: '重新上传', exact: true })
      await expect(restart).toBeVisible({ timeout: 60000 })
      await expect(panel).toContainText('8.0 MB')
      await expect(panel).toContainText('继续上传')
      expect(failures).toBe(6)
      if (process.env.UPLOAD_SCREENSHOTS) {
        const capture = teacher ? panel.locator('.el-dialog') : panel
        await capture.screenshot({
          path:
            process.env.UPLOAD_SCREENSHOTS +
            '/' +
            (teacher ? '009-material-recovery' : '005-upload-recovery') +
            '.png',
          animations: 'disabled',
        })
      }
      await restart.click()
      await page
        .locator('.el-message-box')
        .getByRole('button', { name: '重新上传', exact: true })
        .click()
      if (teacher) {
        await expect(panel).not.toBeVisible()
        const list = await api(request, f.teacher, 'GET', '/courses/' + f.course.id + '/materials')
        expect(list).toHaveLength(1)
        expect(list[0].title).toBe('公共建筑设计案例')
      } else {
        await expect(page.getByRole('dialog', { name: '提交成功' })).toBeVisible()
        expect(
          (
            await api(
              request,
              f.student,
              'GET',
              '/assignments/' + f.assignment.id + '/my-submission',
            )
          ).submit_count,
        ).toBe(1)
      }
      expect(ids.size).toBe(2)
    },
  )
}

async function captureUploadUI(locator, name) {
  if (!process.env.UPLOAD_SCREENSHOTS) return
  const page = locator.page()
  await page.mouse.move(1, 1)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await locator.screenshot({
    path: process.env.UPLOAD_SCREENSHOTS + '/' + name + '.png',
    animations: 'disabled',
  })
}

test('选择反馈：学生更换、移除、满额后重新添加', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 1600 })
  const f = await fixture(request)
  await login(page, f.student, '/student/assignments/' + f.assignment.id)
  const panel = page.locator('aside.panel').filter({ hasText: '提交作业' })
  const file = panel.locator('input[type=file]:not([multiple])')
  const source = {
    name: '期末设计成果.zip',
    mimeType: 'application/zip',
    buffer: Buffer.alloc(1024 * 1024),
  }
  await expect(panel).toContainText('选择作业源文件')
  await captureUploadUI(panel, '005-upload-empty')
  await file.setInputFiles(source)
  await file.setInputFiles({ ...source, name: '错误.pdf' })
  await expect(panel.getByRole('alert')).toContainText('保留之前')
  await expect(panel).toContainText(source.name)
  await panel.getByText('移除文件', { exact: true }).click()
  await expect(panel).toContainText('选择作业源文件')
  await file.setInputFiles(source)
  const image = { name: '总平面图.png', mimeType: 'image/png', buffer: await sampleDrawing() }
  await panel.locator('input[multiple]').setInputFiles(image)
  await expect(panel).toContainText('还可添加 1 张')
  await expect(panel).toContainText('尚未提交')
  await captureUploadUI(panel, '005-checklist')
  const picker = page.waitForEvent('filechooser')
  await panel.getByText('＋ 继续添加图片').click()
  await (await picker).setFiles({ ...image, name: '立面图.png', buffer: await sampleDrawing(true) })
  await expect(panel).toContainText('已达到数量上限')
  await expect(panel.getByText('＋ 继续添加图片')).toHaveCount(0)
  await captureUploadUI(panel, '005-preview-full')
  await panel.getByRole('button', { name: '删除第 1 张预览图' }).click()
  await expect(panel.getByText('＋ 继续添加图片')).toBeVisible()
  await panel.locator('input[multiple]').setInputFiles(image)
  await expect(panel).toContainText('已达到数量上限')
})
test('教师名单导入：共用同一会话验证日常课页签与临时课弹窗', async ({ page, request }) => {
  const teacher = await loginActor(request, 'teacher')
  await login(page, teacher, '/teacher/courses')
  for (const temporary of [false, true]) {
    await test.step(temporary ? '临时课弹窗' : '日常课页签', async () => {
      const course = await api(
        request,
        teacher,
        'POST',
        '/courses',
        {
          name: '公共建筑设计',
          group_enabled: false,
          ...(temporary
            ? {
                course_type: 'temporary',
                activity_start_at: '2027-03-01 08:00:00',
                activity_end_at: '2027-03-02 08:00:00',
              }
            : {}),
        },
        201,
      )
      await page.goto('/teacher/courses/' + course.id)
      await page.getByRole('button', { name: '学生名单', exact: true }).click()
      const dialog = temporary
        ? page.getByRole('dialog', { name: '学生名单', exact: true })
        : page.getByRole('tabpanel', { name: '学生名单' })
      const book = new ExcelJS.Workbook()
      book.addWorksheet('名单').addRows([
        ['学号', '姓名'],
        [temporary ? '20260401' : '20260301', '陈晨'],
        [temporary ? '20260402' : '20260302', '李明'],
        [temporary ? '20260402' : '20260302', '李明'],
        ['20260303', ''],
      ])
      await dialog.locator('input[type=file]').setInputFiles({
        name: '课程名单.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: Buffer.from(await book.xlsx.writeBuffer()),
      })
      await expect(dialog).toContainText('第 5 行')
      await expect(dialog).toContainText('学号或姓名为空')
      await expect(dialog).toContainText('陈晨')
      await captureUploadUI(dialog, temporary ? '002-temporary-roster' : '002-course-import-result')
      await dialog.locator('.el-alert__close-btn').click()
      if (!temporary) await captureUploadUI(dialog, '002-course-members')
    })
  }
})

test('组织方式：关闭分组的课程仍显示两项并提示如何开启', async ({ page, request }) => {
  const f = await fixture(request)
  await login(page, f.teacher, '/teacher/courses/' + f.course.id)
  await page.getByRole('button', { name: '发布新作业', exact: true }).click()
  const form = page.getByRole('dialog', { name: '创建作业' })
  await expect(form.getByRole('radio', { name: '个人作业' })).toBeChecked()
  await expect(form.getByRole('radio', { name: '分组作业' })).toBeDisabled()
  await expect(form).toContainText('编辑课程')
  await expect(form.getByText('指定成员提交')).toHaveCount(0)
  await captureUploadUI(form.locator('.rule-section'), '004-individual-only')
})
test('选择反馈：作业预览图要求与通知插图', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 3100 })
  const f = await fixture(request, { group: true })
  await login(page, f.teacher, '/teacher/courses/' + f.course.id)
  await page.getByRole('button', { name: '发布新作业', exact: true }).click()
  const form = page.getByRole('dialog', { name: '创建作业' }).locator('.el-dialog')
  await form.getByLabel('作业标题', { exact: true }).fill('公共建筑设计期末作业')
  await form.getByLabel('作业摘要', { exact: true }).fill('提交设计源文件和成果图')
  await form
    .getByRole('textbox', { name: '作业要求富文本' })
    .fill('请将设计源文件打包为 ZIP，并另附总平面图和立面图。')
  await expect(form.getByText('在线作答')).toHaveCount(0)
  await expect(form.locator('.size-options .el-radio-button')).toHaveText([
    '10 MB',
    '30 MB',
    '80 MB',
    '150 MB',
    '250 MB',
    '500 MB',
    '1 GB',
  ])
  const grade = form.locator('.deadline-grade .el-switch')
  const score = form.locator('.deadline-grade .el-input-number')
  await expect(score).toBeVisible()
  await grade.click()
  await expect(score).toBeHidden()
  await grade.click()
  await expect(score).toBeVisible()
  const attempts = form.locator('.rule-box .el-select').first()
  await attempts.click()
  await page.getByRole('option', { name: '不允许重交', exact: true }).click()
  await expect(form.locator('.mode-options')).toHaveCount(0)
  await attempts.click()
  await page.getByRole('option', { name: '不限', exact: true }).click()
  await form.getByText('追加提交', { exact: true }).click()
  const formats = form.getByLabel('允许的文件后缀名')
  await formats.fill('.pdf，PDF')
  const toggle = form.getByRole('button', { name: /常用格式/ })
  const choices = form.locator('.format-row')
  await page.setViewportSize({ width: 1120, height: 560 })
  await form.getByText('参与评分', { exact: true }).scrollIntoViewIfNeeded()
  await toggle.click()
  const checkLayout = async () => {
    await expect(choices).toBeVisible()
    const [button, list, next] = await Promise.all([
      toggle.boundingBox(),
      choices.boundingBox(),
      form.getByText('要求提交', { exact: true }).boundingBox(),
    ])
    expect(list.y).toBeGreaterThanOrEqual(button.y + button.height - 1)
    expect(list.y + list.height).toBeLessThanOrEqual(next.y + 1)
    expect(await choices.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
  await checkLayout()
  const zip = page.getByRole('button', { name: 'ZIP', exact: true })
  await zip.click()
  await expect(formats).toHaveValue('pdf, zip')
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  await expect(formats).toHaveValue('zip')
  await form.getByText('要求提交', { exact: true }).click()
  await expect(form.locator('.file-section .el-select')).toBeVisible()
  await form.locator('input[type=file]').setInputFiles({
    name: '总平面图示意.png',
    mimeType: 'image/png',
    buffer: await sampleDrawing(),
  })
  await expect(form.locator('.rich-image img')).toBeVisible()
  await form.getByText('单文件上限', { exact: true }).click()
  await page.setViewportSize({ width: 1440, height: 3100 })
  await captureUploadUI(form.locator('.file-section'), '004-formats-open')
  await toggle.click()
  await expect(choices).toBeHidden()
  await captureUploadUI(form, '004-assignment-form')
  await captureUploadUI(form.locator('.rule-section'), '004-submission-rules')
  await captureUploadUI(form.locator('.file-section'), '004-file-rules')
  await captureUploadUI(form.locator('.settings'), '004-settings')
  await form.getByText('分组作业', { exact: true }).click()
  await expect(form.getByRole('radio', { name: '指定成员提交' })).toBeChecked()
  await form.getByText('任一组员提交', { exact: true }).click()
  await expect(form.getByRole('radio', { name: '任一组员提交' })).toBeChecked()
  await captureUploadUI(form.locator('.rule-section'), '004-group-rules')
  await form.getByText('个人作业', { exact: true }).click()
  await expect(form.getByText('任一组员提交')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 1250 })
  const settings = form.locator('.settings')
  await expect
    .poll(() => settings.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(1)
  await captureUploadUI(settings, '004-settings-mobile')
  await toggle.click()
  await checkLayout()
  await captureUploadUI(form.locator('.file-section'), '004-formats-mobile')
  await page.setViewportSize({ width: 1440, height: 3100 })
  await form.getByRole('button', { name: '保存', exact: true }).click()
  await expect(form).toBeHidden()
  const works = await api(request, f.teacher, 'GET', '/courses/' + f.course.id + '/assignments')
  expect(works.find((a) => a.title === '公共建筑设计期末作业')).toMatchObject({
    max_file_mb: 250,
    allow_resubmit_count: -1,
    submission_mode: 'append',
    allowed_extensions: 'zip',
    type: 'document',
    preview_max_count: 3,
  })
  await page.getByRole('tab', { name: /^通知/ }).click()
  await page.getByRole('button', { name: '发布通知', exact: true }).click()
  const notice = page.getByRole('dialog', { name: '发布通知' }).locator('.el-dialog')
  await notice.getByLabel('标题', { exact: true }).fill('期末作业提交提醒')
  await notice
    .getByRole('textbox', { name: '通知内容富文本' })
    .fill('请在截止时间前提交设计文件，并确认已收到提交回执。')
  await expect(notice.getByRole('button', { name: '插入图片', exact: true })).toBeVisible()
  await notice.locator('input[type=file]').setInputFiles({
    name: '立面示意.png',
    mimeType: 'image/png',
    buffer: await sampleDrawing(true),
  })
  await expect(notice.locator('.rich-image img')).toBeVisible()
  await captureUploadUI(notice, '008-notice-publish')
})

test('作业名单：调整只用于本次作业，直接发布和历史折叠', async ({ page, request }) => {
  const f = await fixture(request, {
    group: true,
    names: { leader: '林知远', member: '陈雨桐', other: '王晨' },
  })
  const base = '/courses/' + f.course.id
  await login(page, f.teacher, '/teacher' + base)
  await page.getByRole('button', { name: '发布新作业', exact: true }).click()
  const form = page.getByRole('dialog', { name: '创建作业' })
  await form.getByLabel('作业标题', { exact: true }).fill('场地总平面与节点图')
  await form.getByLabel('作业摘要', { exact: true }).fill('按组提交设计成果。')
  await form.getByText('分组作业', { exact: true }).click()
  await expect(form).toContainText(/2 组.*3 人/)
  await form.getByText('查看名单', { exact: true }).click()
  const roster = page.getByRole('dialog', { name: '本次作业分组名单' })

  const lines = roster.locator('.roster-line')
  const editor = roster.locator('.editor')
  const button = (root, name) => root.getByRole('button', { name, exact: true })
  await button(roster, '取消').click()
  await form.getByText('任一组员提交', { exact: true }).click()
  await form.getByText('查看名单', { exact: true }).click()
  await expect(roster.getByRole('columnheader', { name: '提交人' })).toHaveCount(0)
  await button(lines.first(), '编辑').click()
  await expect(editor.getByText('同组长')).toHaveCount(0)
  await button(editor, '取消').click()
  await button(roster, '取消').click()
  await form.getByText('指定成员提交', { exact: true }).click()
  await form.getByText('查看名单', { exact: true }).click()
  await button(roster, '＋ 新增小组').click()
  await button(editor, '取消').click()
  await expect(lines).toHaveCount(2)
  await button(lines.first(), '编辑').click()
  await roster.getByLabel('第1组名称').fill('临时小组')
  await button(editor, '完成').click()
  await button(roster, '恢复课程分组').click()
  await expect(lines.first()).not.toContainText('临时小组')
  await button(lines.first(), '编辑').click()
  await roster.getByLabel('第1组名称').fill('场地设计组')
  await button(editor, '完成').click()
  const move = async () => {
    await button(lines.last(), '编辑').click()
    await editor.getByLabel('添加成员').fill('陈雨桐')
    await page.getByRole('option', { name: /陈雨桐.*场地设计组/ }).click()
  }
  await move()
  await button(editor, '取消').click()
  await expect(lines.first()).toContainText('陈雨桐')
  await move()
  await roster.getByLabel('第2组名称').fill('节点设计组')
  await editor.getByText('同组长').click()
  await expect(editor.getByLabel('指定提交人')).toBeVisible()
  await editor.getByText('同组长').click()
  await captureUploadUI(roster.locator('.edit-cell'), '004-roster-edit')
  await button(editor, '完成').click()
  await expect(lines.first()).not.toContainText('陈雨桐')
  await expect(lines.last()).toContainText('陈雨桐')
  await captureUploadUI(roster.locator('.el-dialog'), '004-roster-list')
  await roster.getByRole('button', { name: '确定', exact: true }).click()
  await form.getByRole('button', { name: '发布', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: '确认发布分组作业' })
  await expect(confirm.locator('input')).toHaveCount(0)
  await expect(confirm).toContainText('场地总平面与节点图')
  await button(confirm, '修改名单').click()
  await button(roster, '恢复课程分组').click()
  await button(roster, '取消').click()
  await expect(confirm).toContainText('场地设计组')
  await button(confirm, '修改名单').click()
  await button(roster, '完成调整').click()
  await captureUploadUI(confirm.locator('.el-dialog'), '004-assignment-publish')
  await confirm.getByRole('button', { name: '确认发布', exact: true }).click()
  await expect(form).toBeHidden()
  const rows = await api(request, f.teacher, 'GET', base + '/assignments')
  const work = rows.find((a) => a.title === '场地总平面与节点图')
  expect(work.status).toBe('published')
  const path = '/assignments/' + work.id
  const groups = await api(request, f.teacher, 'GET', path + '/groups')
  expect(groups[0].name).toBe('场地设计组')
  expect(groups[0].members.length).toBe(1)
  expect(groups[1].members.length).toBe(2)
  expect((await api(request, f.teacher, 'GET', base + '/groups'))[0].members.length).toBe(2)
  expect(groups[0].locked_at).toBeTruthy()
  const now = Date.parse(work.server_now.replace(' ', 'T') + '+08:00')
  const date = (days) =>
    new Date(now + days * 86400000 + 28800000).toISOString().slice(0, 19).replace('T', ' ')
  await api(request, f.teacher, 'PUT', path, { deadline: date(2) })
  await api(request, f.teacher, 'PUT', '/assignments/' + f.assignment.id, {
    title: '村庄公共空间调查',
  })
  const create = async (title, days) =>
    api(
      request,
      f.teacher,
      'POST',
      base + '/assignments',
      { title, deadline: date(days), assignment_summary: title, status: 'published' },
      201,
    )
  const submitted = await create('已交的调研报告', 1)
  await api(
    request,
    f.student,
    'POST',
    '/assignments/' + submitted.id + '/submit',
    { content: '报告', base_version: 0 },
    201,
  )
  const old = await create('往期作业', -3)
  await api(
    request,
    f.student,
    'POST',
    '/assignments/' + old.id + '/submit',
    { content: '往期', base_version: 0 },
    201,
  )
  await create('待补交的分析图', -1)
  const closed = await create('已关闭作业', 3)
  await api(request, f.teacher, 'POST', '/assignments/' + closed.id + '/close')
  await page.evaluate(() => localStorage.removeItem('hw_session'))
  await page.goto('/login')
  await login(page, f.student, '/student' + base)
  await page.getByRole('tab', { name: /^作业/ }).click()
  await expect(page.locator('.nearest-card')).toContainText(work.title)
  await expect(page.locator('.assignment-card').filter({ hasText: submitted.title })).toContainText(
    '已提交',
  )
  await expect(
    page.locator('.assignment-card').filter({ hasText: '待补交的分析图' }),
  ).toContainText('逾期未交')
  await expect(page.getByText(old.title, { exact: true })).toHaveCount(0)
  const history = page.locator('.history-toggle')
  await expect(history).toContainText('2')
  await captureUploadUI(page.locator('.panel').filter({ has: history }), '004-current-work')
  await history.click()
  await expect(page.getByText(old.title, { exact: true })).toBeVisible()
  await expect(page.getByText(closed.title, { exact: true })).toBeVisible()
})

test('未锁定时禁用分组，个人作业可直接发布', async ({ page, request }) => {
  const teacher = await loginActor(request, 'teacher')
  const course = await api(
    request,
    teacher,
    'POST',
    '/courses',
    { name: '环境设计', group_enabled: true },
    201,
  )
  const base = '/courses/' + course.id
  await login(page, teacher, '/teacher' + base)
  await page.getByRole('button', { name: '发布新作业', exact: true }).click()
  const form = page.getByRole('dialog', { name: '创建作业' })
  await expect(form.getByRole('radio', { name: '分组作业' })).toBeDisabled()
  await expect(form).toContainText('锁定课程分组')
  await form.getByLabel('作业标题', { exact: true }).fill('个人调研')
  await form.getByLabel('作业摘要', { exact: true }).fill('提交个人调研报告')
  await form.getByRole('button', { name: '发布', exact: true }).click()
  await expect(form).toBeHidden()
  const [published] = await api(request, teacher, 'GET', base + '/assignments')
  expect(published).toMatchObject({ status: 'published', work_mode: 'individual' })
})

test('提交反馈：成功后直接查看合并历史和旧版本', async ({ page, request }) => {
  const f = await fixture(request)
  const path = '/assignments/' + f.assignment.id
  await api(request, f.teacher, 'PUT', path, { allow_resubmit_count: 2 })
  await login(page, f.student, '/student' + path)
  await selectFiles(page, Buffer.from('first'))
  await submit(page)
  await expectSubmissionCount(page, 1)
  await page.getByRole('button', { name: /^(修改提交|修改并重新提交)$/ }).click()
  await selectFiles(page, Buffer.from('second'))
  await page.getByRole('button', { name: /^(确认提交修改|确认重新提交|确认提交)$/ }).click()
  const replace = page.getByRole('button', { name: /^(确认替换|仍要提交)$/ })
  const receipt = page.getByRole('dialog', { name: '提交成功' })
  await replace.or(receipt).first().waitFor()
  if (await replace.isVisible()) await replace.click()
  await expect(receipt).toContainText('预览图 1 张')
  await captureUploadUI(receipt.locator('.el-dialog'), '005-receipt')
  await receipt.getByText('查看提交历史').click()
  const history = page.getByRole('dialog', { name: '提交历史' })
  const rows = history.locator('article')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('当前有效')
  await expect(rows.last()).toContainText('已替换')
  await expect(rows.last().getByText('下载')).toHaveCount(0)
  await expect(history).not.toContainText('MH-')
  await rows.first().getByText('展开').click()
  await expect(rows.first()).toContainText('MH-')
  await captureUploadUI(history.locator('.el-dialog'), '005-history')
})

test('成绩汇总：隐藏非计分列并适应窗口宽度', async ({ page, request }) => {
  const teacher = await loginActor(request, 'teacher')
  const course = await api(request, teacher, 'POST', '/courses', { name: '城乡规划设计' }, 201)
  const base = '/courses/' + course.id
  const students = []
  for (const name of ['林知远', '陈雨桐', '王晨']) {
    const username = String(260101061 + students.length)
    await api(request, teacher, 'POST', base + '/students', { username, name }, 201)
    students.push(await loginActor(request, username))
  }
  const works = []
  for (const title of ['场地分析', '功能分区图', '总平面汇报', '过程练习', '课堂签到']) {
    works.push(
      await api(
        request,
        teacher,
        'POST',
        base + '/assignments',
        {
          title,
          assignment_summary: title,
          status: 'published',
          counts_toward_grade: title !== '课堂签到',
        },
        201,
      ),
    )
  }
  await api(request, teacher, 'PUT', base + '/grade-config', {
    daily_ratio: 60,
    final_ratio: 40,
    grade_absent_mode: 'zero',
    final_assignment_id: works[2].id,
    weights: works
      .slice(0, 4)
      .map((a, i) => ({ assignment_id: a.id, grade_weight: [20, 40, 0, 0][i] })),
  })
  for (const [i, scores] of [
    [80, 90, 85],
    [84, null, 86],
    [76, 80, 92],
  ].entries()) {
    for (const [j, score] of scores.entries()) {
      const path = '/assignments/' + works[j].id
      await api(
        request,
        students[i],
        'POST',
        path + '/submit',
        { content: '作业', base_version: 0 },
        201,
      )
      if (score === null) continue
      const saved = await api(request, students[i], 'GET', path + '/my-submission')
      await api(request, teacher, 'POST', path + '/grade', {
        score,
        comment: '',
        id: saved.id,
        kind: 'individual',
      })
    }
  }
  await login(page, teacher, '/teacher' + base)
  await page.getByRole('tab', { name: '成绩汇总' }).click()
  const table = page.locator('.summary-table')
  await expect(table).toContainText('86.0')
  await expect(table).not.toContainText(/课堂签到|过程练习|查看评分/)
  await expect(table.locator('.grade-entry')).toHaveCount(9)
  for (const width of [1920, 1366, 390, 1440]) {
    await page.setViewportSize({ width, height: 980 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true)
    await expect(
      table.locator('tbody tr').first().locator('.el-table-fixed-column--left'),
    ).toHaveCount(width <= 760 ? 1 : 2)
    if (width > 760)
      await expect
        .poll(() =>
          table
            .locator('.el-scrollbar__wrap')
            .first()
            .evaluate((el) => el.scrollWidth - el.clientWidth),
        )
        .toBeLessThanOrEqual(1)
  }
  await captureUploadUI(page.locator('.panel').filter({ has: table }), '007-course-summary')
  await table.getByRole('button', { name: '85.0', exact: true }).click()
  const workspace = page.getByRole('dialog', { name: /作业批改/ })
  await expect(workspace.getByRole('button', { name: '修改评分' })).toBeVisible()
  await workspace.getByRole('button', { name: '关闭', exact: true }).click()
  await page.getByRole('button', { name: '占比设置', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: /成绩占比设置/ })
  await expect(dialog).toContainText('过程练习')
  await expect(dialog).not.toContainText('课堂签到')
  await captureUploadUI(dialog.locator('.el-dialog'), '007-grade-settings')
  await dialog.getByText('返回核对', { exact: true }).click()
  await page.getByText('仅显示课程成绩', { exact: true }).click()
  await expect(table.locator('.grade-entry')).toHaveCount(0)
  await expect(table).toContainText('86.0')
  await captureUploadUI(page.locator('.panel').filter({ has: table }), '007-course-grades-only')
})

test(
  '07 回执丢失，返回课程重开只查原回执且无重复上传',
  { tag: '@core' },
  async ({ page, request }) => {
    const f = await fixture(request, { simple: true })
    const pagePath = '/student/assignments/' + f.assignment.id
    const writes = []
    let originalReceipt
    page.on('request', (req) => {
      if (
        req.method() === 'POST' &&
        /\/api\/upload-sessions(?:\/[^/]+\/complete)?$/.test(req.url())
      )
        writes.push(req.url())
    })
    await page.route('**/api/upload-sessions/*/complete', async (route) => {
      const response = await route.fetch()
      originalReceipt = await response.json()
      await route.abort('failed')
    })
    await login(page, f.student, pagePath)
    await page.locator('input[type=file]:not([multiple])').setInputFiles({
      name: 'work.zip',
      mimeType: 'application/zip',
      buffer: png,
    })
    await page.getByRole('button', { name: '确认提交', exact: true }).click()
    const defer = page.getByRole('button', { name: '稍后确认，返回课程', exact: true })
    await expect(defer).toBeEnabled()
    expect(originalReceipt.receipt_no).toBeTruthy()
    await defer.click()
    await expect(page).toHaveURL(/\/student\/courses\/\d+$/)
    await page.goto(pagePath)
    await expect(page.getByRole('dialog', { name: '提交成功' })).toContainText(
      originalReceipt.receipt_no,
    )
    expect(writes).toHaveLength(2)
    const current = await api(
      request,
      f.student,
      'GET',
      '/assignments/' + f.assignment.id + '/my-submission',
    )
    expect(current.submit_count).toBe(1)
    expect(await api(request, f.student, 'GET', current.api_base + '/receipts')).toHaveLength(1)
  },
)
