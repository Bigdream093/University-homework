import { test, expect } from '@playwright/test'
import { loginActor } from './helpers/auth.mjs'

test('资料可临时移到顶部，师生共享顺序，并可查看上传表单', async ({ page, request }, testInfo) => {
  const teacher = await loginActor(request, 'teacher')
  const headers = { Authorization: `Bearer ${teacher.token}` }
  const course = await (
    await request.post('/api/courses', {
      headers,
      data: { name: '资料布局验收' },
    })
  ).json()
  for (const title of ['资料乙', '资料甲']) {
    const response = await request.post(`/api/courses/${course.id}/materials`, {
      headers,
      multipart: {
        title,
        file: { name: `${title}.txt`, mimeType: 'text/plain', buffer: Buffer.from(title) },
      },
    })
    expect(response.status()).toBe(201)
  }
  await page.goto('/login')
  await page.evaluate((actor) => {
    localStorage.setItem('hw_session', JSON.stringify({ token: actor.token, user: actor.user }))
  }, teacher)
  await page.goto(`/teacher/courses/${course.id}`)
  await page.getByRole('tab', { name: '学习资料', exact: true }).click()
  const panel = page.getByRole('tabpanel', { name: '学习资料', exact: true })
  const rows = page.locator('.el-table__body-wrapper tbody tr')
  async function checkToolbar() {
    const response = page.waitForResponse(
      (res) =>
        res.url().endsWith(`/courses/${course.id}/materials`) && res.request().method() === 'GET',
    )
    await panel.getByRole('button', { name: '刷新资料', exact: true }).click()
    expect((await response).ok()).toBe(true)
    for (const name of ['查看已下载', '下载说明', '打开下载文件夹']) {
      await expect(panel.getByRole('button', { name, exact: true })).toHaveCount(0)
    }
  }
  const limit = (await (await request.get('/api/client-policy')).json()).materialUploadMaxBytes
  if (limit === 1024 ** 2) {
    await panel.getByRole('button', { name: '上传资料', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '上传资料' })
    await expect(dialog.getByText('单文件不超过 1 MB', { exact: true })).toBeVisible()
    await dialog.getByRole('textbox').first().fill('超限测试')
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'large.txt',
      mimeType: 'text/plain',
      buffer: Buffer.alloc(limit + 1),
    })
    const attempts = []
    const track = (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/upload-sessions')) attempts.push(req)
    }
    page.on('request', track)
    await dialog.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.getByText('课程资料单文件不能超过 1 MB', { exact: true })).toBeVisible()
    expect(attempts).toHaveLength(0)
    page.off('request', track)
    await dialog.getByRole('button', { name: '关闭', exact: true }).click()
    await expect(page.getByText('课程资料单文件不能超过 1 MB', { exact: true })).toHaveCount(0)
  }
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('资料甲')
  await expect(rows.first().getByRole('button', { name: '上移', exact: true })).toBeDisabled()
  for (const name of ['查看下载记录', '下载', '编辑', '删除', '下移'])
    await expect(rows.first().getByRole('button', { name, exact: true })).toBeVisible()
  await rows.first().getByRole('button', { name: '下移', exact: true }).click()
  await expect(rows.first()).toContainText('资料乙')
  await rows.last().getByRole('button', { name: '上移', exact: true }).click()
  await expect(rows.first()).toContainText('资料甲')
  await rows.last().getByRole('button', { name: '移到顶部', exact: true }).click()
  await expect(rows.first()).toContainText('资料乙')
  await expect(rows.first().getByRole('button', { name: '移到顶部', exact: true })).toBeDisabled()
  await expect(rows.last().getByRole('button', { name: '下移', exact: true })).toBeDisabled()
  await rows.first().getByRole('button', { name: '下移', exact: true }).click()
  await expect(rows.first()).toContainText('资料甲')
  await rows.last().getByRole('button', { name: '移到顶部', exact: true }).click()
  await expect(rows.first()).toContainText('资料乙')
  await checkToolbar()
  await page.screenshot({
    path: testInfo.outputPath('teacher-materials-compact.png'),
    fullPage: true,
  })
  await panel.getByRole('button', { name: '上传资料', exact: true }).click()
  const upload = page.getByRole('dialog', { name: '上传资料', exact: true })
  await upload.getByRole('textbox').nth(0).fill('场地分析参考资料')
  await upload.getByRole('textbox').nth(1).fill('供各小组核对场地现状与提交要求。')
  await expect(upload.getByText('点击选择或拖拽文件到这里', { exact: true })).toBeVisible()
  await upload.getByRole('button', { name: '保存', exact: true }).click({ trial: true })
  await page.screenshot({
    path: testInfo.outputPath('material-upload-dialog.png'),
    animations: 'disabled',
  })
  await upload.getByRole('button', { name: '关闭', exact: true }).click()

  const username = `material-${Date.now()}`
  expect(
    (
      await request.post(`/api/courses/${course.id}/students`, {
        headers,
        data: { username, name: '资料验收学生' },
      })
    ).status(),
  ).toBe(201)
  const student = await loginActor(request, username)
  await page.evaluate((actor) => {
    localStorage.setItem('hw_session', JSON.stringify({ token: actor.token, user: actor.user }))
  }, student)
  await page.goto(`/student/courses/${course.id}`)
  await page.getByRole('tab', { name: '学习资料', exact: true }).click()
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('资料乙')
  await expect(rows.first().getByRole('button', { name: '下载', exact: true })).toBeVisible()
  await checkToolbar()
  await page.screenshot({
    path: testInfo.outputPath('student-materials-compact.png'),
    fullPage: true,
  })
})

test('04 窄屏和宽屏均能下载同一份学习资料', { tag: '@core' }, async ({ page, request }) => {
  const teacher = await loginActor(request, 'teacher')
  const headers = { Authorization: `Bearer ${teacher.token}` }
  const courseResponse = await request.post('/api/courses', {
    headers,
    data: { name: '学生资料下载' },
  })
  expect(courseResponse.status()).toBe(201)
  const course = await courseResponse.json()
  const username = 'material-core-' + Date.now()
  expect(
    (
      await request.post(`/api/courses/${course.id}/students`, {
        headers,
        data: { username, name: '资料下载学生' },
      })
    ).status(),
  ).toBe(201)
  const filename = '规划很长很长的参考资料与图纸说明.pdf'
  const content = Buffer.from('sample fixture download bytes')
  expect(
    (
      await request.post(`/api/courses/${course.id}/materials`, {
        headers,
        multipart: {
          title: '空间规划参考资料',
          file: { name: filename, mimeType: 'application/pdf', buffer: content },
        },
      })
    ).status(),
  ).toBe(201)
  const student = await loginActor(request, username)
  await page.addInitScript((actor) => {
    localStorage.setItem('hw_session', JSON.stringify({ token: actor.token, user: actor.user }))
  }, student)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/student/courses/${course.id}`)
  await page.getByRole('tab', { name: '学习资料', exact: true }).click()
  const panel = page.getByRole('tabpanel', { name: '学习资料', exact: true })
  const cards = panel.getByRole('list', { name: '学习资料列表' })
  const rows = panel.locator('.el-table__body-wrapper tbody tr')
  const narrowButton = cards.getByRole('button', { name: '下载 空间规划参考资料' })
  async function download(button) {
    await expect(button).toBeInViewport()
    const pending = page.waitForEvent('download')
    await button.click()
    const download = await pending
    expect(download.suggestedFilename()).toBe(filename)
    expect(await download.failure()).toBeNull()
    const stream = await download.createReadStream()
    const data = []
    for await (const chunk of stream) data.push(chunk)
    expect(Buffer.concat(data)).toEqual(content)
  }
  await expect(cards.getByRole('listitem')).toHaveCount(1)
  await expect(rows).toHaveCount(0)
  await download(narrowButton)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await expect(cards).toHaveCount(0)
  await expect(rows).toHaveCount(1)
  await download(rows.getByRole('button', { name: '下载', exact: true }))
})

test('Windows 下载记录保留移走或删除的文件，定位时重新检查状态', async ({ page, request }) => {
  const teacher = await loginActor(request, 'teacher')
  const response = await request.post('/api/courses', {
    headers: { Authorization: `Bearer ${teacher.token}` },
    data: { name: '下载记录验收' },
  })
  expect(response.status()).toBe(201)
  const course = await response.json()
  await page.addInitScript((actor) => {
    localStorage.setItem('hw_session', JSON.stringify({ token: actor.token, user: actor.user }))
    window.mohenDesktop = {
      listCompletedDownloads: async () => [
        { requestId: 'a', fileName: '已移走.pdf', completedAt: 1000, status: 'missing' },
        { requestId: 'b', fileName: '成绩汇总.xlsx', completedAt: 1000, status: 'available' },
        {
          requestId: 'numbered',
          fileName: '成绩汇总 (2).xlsx',
          completedAt: 1000,
          status: 'available',
        },
        { requestId: 'c', fileName: '外接硬盘.zip', completedAt: 1000, status: 'unavailable' },
      ],
      openCompletedDownloadFolder: async (id) =>
        id === 'numbered' ? { status: 'available', location: 'folder' } : { status: 'missing' },
    }
  }, teacher)
  await page.goto(`/teacher/courses/${course.id}`)
  await page.getByRole('tab', { name: '学习资料', exact: true }).click()
  await page.getByRole('button', { name: '查看已下载', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '查看已下载' })
  const missing = dialog.getByRole('row').filter({ hasText: '已移走.pdf' })
  await expect(missing).toContainText('文件已移动或删除')
  await expect(missing.getByRole('button', { name: '在文件夹中显示' })).toBeDisabled()
  await expect(dialog.getByRole('row').filter({ hasText: '外接硬盘.zip' })).toContainText(
    '暂时无法访问保存位置',
  )
  const excel = dialog.getByRole('row').filter({ hasText: '成绩汇总.xlsx' })
  const locate = excel.getByRole('button', { name: '在文件夹中显示' })
  await expect(locate).toBeEnabled()
  await locate.click()
  await expect(excel).toContainText('文件已移动或删除')
  await expect(locate).toBeDisabled()

  const copy = dialog.getByRole('row').filter({ hasText: '成绩汇总 (2).xlsx' })
  const copyLocate = copy.getByRole('button', { name: '在文件夹中显示' })
  await copyLocate.click()
  await expect(page.getByText('未能选中文件，已打开实际保存文件夹', { exact: true })).toBeVisible()
  await expect(copy).toContainText('已下载')
  await expect(copyLocate).toBeEnabled()
})
