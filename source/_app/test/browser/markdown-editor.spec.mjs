import { test, expect } from '@playwright/test'
import { loginActor } from './helpers/auth.mjs'

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEElEQVQImWMQDfWDIwacHAClqwihzfiS1QAAAABJRU5ErkJggg==',
  'base64',
)
async function actor(request, username = 'teacher') {
  return loginActor(request, username)
}
async function session(page, user, url) {
  await page.goto('/login')
  await page.evaluate((user) => {
    localStorage.setItem('hw_session', JSON.stringify({ token: user.token, user: user.user }))
  }, user)
  await page.goto(url)
}

test('Rich-text assignment: PPT paste, drop, merged cells, resized columns and saved images', async ({
  page,
  request,
}, testInfo) => {
  const teacher = await actor(request)
  const headers = { Authorization: `Bearer ${teacher.token}` }
  const course = await (
    await request.post('/api/courses', {
      headers,
      data: { name: '图文编辑验收' },
    })
  ).json()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await session(page, teacher, `/teacher/courses/${course.id}`)
  await page.getByRole('button', { name: '发布新作业', exact: true }).click()
  const form = page.getByRole('dialog', { name: '创建作业', exact: true })
  await form.getByLabel('作业标题', { exact: true }).fill('截图与表格作业')
  await form.getByLabel('作业摘要', { exact: true }).fill('简要说明任务和成果要求')
  const editor = form.getByRole('textbox', {
    name: '作业要求富文本',
    exact: true,
  })
  await editor.fill('作业目标：请提交三张分析图')
  await form.getByRole('button', { name: '插入表格', exact: true }).click()
  await page.getByRole('button', { name: '确认插入' }).click()
  await expect(editor.locator('table')).toBeVisible()
  const cells = editor.locator('td,th')
  await cells.nth(0).click()
  await cells.nth(1).click({ modifiers: ['Shift'] })
  await form.getByRole('button', { name: '合并单元格', exact: true }).click()
  await expect(editor.locator("th[colspan='2'],td[colspan='2']")).toHaveCount(1)
  const resizeCell = editor.locator('tr').nth(1).locator('td').first()
  const resizeCellBox = await resizeCell.boundingBox()
  await page.mouse.move(resizeCellBox.x + resizeCellBox.width - 1, resizeCellBox.y + 10)
  const handle = editor.locator('.column-resize-handle').first()
  await expect(handle).toBeVisible()
  const handleBox = await handle.boundingBox()
  await page.mouse.move(handleBox.x + 1, handleBox.y + 10)
  await page.mouse.down()
  await page.mouse.move(handleBox.x + 45, handleBox.y + 10)
  await page.mouse.up()
  await form
    .locator('input[type=file]')
    .setInputFiles({ name: '选择.png', mimeType: 'image/png', buffer: png })
  await expect(form.getByRole('button', { name: '保存', exact: true })).toBeEnabled()
  await expect(form.locator('.rich-image img')).toHaveCount(1)
  for (const eventType of ['paste', 'drop']) {
    await editor.evaluate(
      (element, { eventType, bytes }) => {
        const file = new File([new Uint8Array(bytes)], eventType + '.png', { type: 'image/png' })
        let event
        if (eventType === 'paste') {
          event = new Event('paste', { bubbles: true, cancelable: true })
          Object.defineProperty(event, 'clipboardData', {
            value: {
              files: [],
              items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }],
              getData: () => '',
            },
          })
        } else {
          const transfer = new DataTransfer()
          transfer.items.add(file)
          event = new DragEvent('drop', {
            dataTransfer: transfer,
            bubbles: true,
            cancelable: true,
            clientX: 100,
            clientY: 200,
          })
        }
        element.dispatchEvent(event)
      },
      { eventType, bytes: [...png] },
    )
    await expect(form.getByRole('button', { name: '保存', exact: true })).toBeEnabled()
    await expect(form.locator('.rich-image img')).toHaveCount(eventType === 'paste' ? 2 : 3)
  }
  await expect
    .poll(() =>
      form
        .locator('.rich-image img')
        .evaluateAll((images) => images.every((img) => img.complete && img.naturalWidth > 0)),
    )
    .toBe(true)
  await form.getByRole('button', { name: '全屏编辑', exact: true }).click()
  await expect(form.locator('.rich-text-editor')).toHaveClass(/fullscreen/)
  await form.getByRole('button', { name: '退出全屏', exact: true }).click()
  await page.screenshot({
    path: testInfo.outputPath('markdown-assignment.png'),
    fullPage: true,
  })
  await form.getByRole('button', { name: '保存', exact: true }).click()
  await expect(form).not.toBeVisible()
  const assignments = await (
    await request.get(`/api/courses/${course.id}/assignments`, { headers })
  ).json()
  expect(assignments[0].description_format).toBe('html')
  expect(assignments[0].description.match(/<img\b/g)).toHaveLength(3)
  expect(assignments[0].description).toContain('colspan="2"')
  expect(assignments[0].description).toMatch(/colwidth="[0-9,]+"/)
  await page.getByRole('heading', { name: /^截图与表格作业\s*个人作业$/ }).click()
  await expect(page.locator('.card-body .rich-text-content table')).toBeVisible()
  await expect
    .poll(() =>
      page
        .locator('.card-body .rich-text-content img')
        .evaluateAll(
          (images) => images.length === 3 && images.every((img) => img.naturalWidth > 0),
        ),
    )
    .toBe(true)
  await page.getByRole('button', { name: '编辑', exact: true }).click()
  const edit = page.getByRole('dialog', { name: '编辑作业', exact: true })
  await expect(edit.getByRole('textbox', { name: '作业要求富文本', exact: true })).toContainText(
    '作业目标',
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() =>
      edit
        .locator('.editor-frame')
        .evaluate((element) => element.scrollWidth >= element.clientWidth),
    )
    .toBe(true)
  await page.screenshot({
    path: testInfo.outputPath('markdown-mobile.png'),
    fullPage: true,
  })
  expect(errors).toEqual([])
})

test('Notices use the shared editor and retain screenshots after saving', async ({
  page,
  request,
}) => {
  const teacher = await actor(request)
  const headers = { Authorization: `Bearer ${teacher.token}` }
  const course = await (
    await request.post('/api/courses', {
      headers,
      data: { name: '通知图文验收' },
    })
  ).json()
  const studentName = '20269888'
  await request.post(`/api/courses/${course.id}/students`, {
    headers,
    data: { username: studentName, name: '截图同学' },
  })
  await session(page, teacher, `/teacher/courses/${course.id}`)
  await page.getByRole('tab', { name: /^通知/ }).click()
  await page.getByRole('button', { name: '发布通知', exact: true }).click()
  const notice = page.getByRole('dialog', { name: '发布通知', exact: true })
  await notice.getByLabel('标题', { exact: true }).fill('图文通知')
  const noticeEditor = notice.getByRole('textbox', { name: '通知内容富文本', exact: true })
  await noticeEditor.fill('请在周五课前提交调研报告，并附上现场照片。')
  if (process.env.RICH_SHOTS)
    await notice.screenshot({
      path: '../docs/assets/screenshots/008-notice-publish.png',
      animations: 'disabled',
    })
  const uploads = []
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().endsWith(`/courses/${course.id}/editor-images`))
      uploads.push(req)
  })
  const prevented = await noticeEditor.evaluate(
    (element, bytes) => {
      const makeFile = (lastModified) =>
        new File([new Uint8Array(bytes)], '通知.png', { type: 'image/png', lastModified })
      const event = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clipboardData', {
        value: {
          files: [makeFile(1000)],
          items: [{ kind: 'file', type: 'image/png', getAsFile: () => makeFile(2000) }],
          getData: (type) =>
            type === 'text/html' ? '<p><img src="https://example.com/image.png"></p>' : '',
        },
      })
      element.dispatchEvent(event)
      return event.defaultPrevented
    },
    [...png],
  )
  expect(prevented).toBe(true)
  await expect(noticeEditor.locator('.rich-image img')).toHaveCount(1)
  expect(uploads).toHaveLength(1)
  await notice.getByRole('button', { name: '立刻发布', exact: true }).click()
  await expect(notice).not.toBeVisible()
  const student = await actor(request, studentName)
  await session(page, student, `/student/courses/${course.id}`)
  await page.getByRole('tab', { name: /^通知/ }).click()
  await page.getByRole('heading', { name: '图文通知', exact: true }).click()
  await expect
    .poll(() =>
      page
        .locator('.rich-text-content img')
        .evaluateAll((images) => images.length > 0 && images.every((img) => img.naturalWidth > 0)),
    )
    .toBe(true)
})

test('Word 混合粘贴、上传失败原位重试、排版和图片回读', async ({ page, request }) => {
  const teacher = await actor(request)
  const headers = { Authorization: 'Bearer ' + teacher.token }
  const course = await (
    await request.post('/api/courses', { headers, data: { name: '城乡规划设计' } })
  ).json()
  await session(page, teacher, '/teacher/courses/' + course.id)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  await btn('发布新作业').click()
  const form = page.getByRole('dialog', { name: '创建作业' })
  await form.getByLabel('作业标题', { exact: true }).fill('村庄公共空间调研')
  await form.getByLabel('作业摘要', { exact: true }).fill('记录公共设施、主要步行路线与活动节点。')
  const editor = form.locator('.rich-editor-surface')
  const shot = async (name, loc = form.locator('.rich-text-editor')) => {
    if (process.env.RICH_SHOTS)
      await loc.screenshot({
        path: '../docs/assets/screenshots/004-rich-' + name + '.png',
        animations: 'disabled',
      })
  }
  const bytes = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 180
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#f0f5fa'
    ctx.fillRect(0, 0, 960, 180)
    ctx.fillStyle = '#8faabf'
    ctx.fillRect(140, 95, 680, 3)
    ctx.textAlign = 'center'
    for (const [i, label] of ['村口广场', '便民服务站', '活动中心', '休闲公园'].entries()) {
      const x = 120 + i * 240
      ctx.fillStyle = i % 2 ? '#176c66' : '#275599'
      ctx.beginPath()
      ctx.arc(x, 96, 12, 0, Math.PI * 2)
      ctx.fill()
      ctx.font = 'bold 22px sans-serif'
      ctx.fillText(label, x, 56)
      ctx.font = '18px sans-serif'
      ctx.fillText('0' + (i + 1), x, 143)
    }
    return canvas.toDataURL().split(',')[1]
  })
  let uploads = 0,
    release
  const wait = new Promise((resolve) => {
    release = resolve
  })
  await page.route('**/editor-images', async (route) => {
    if (++uploads === 1) {
      await wait
      return route.fulfill({ status: 400, json: { message: '图片上传中断，请重试' } })
    }
    return route.continue()
  })
  await editor.evaluate((el, bytes) => {
    const data = new DataTransfer()
    data.setData(
      'text/html',
      '<h2>一、调研任务</h2><p class="MsoNormal" style="font-family:宋体;font-size:12pt;line-height:150%;text-indent:24pt">沿示意路线记录各节点的使用人群、停留时间及主要活动。</p><p><img src="file:///image001.png"></p><h2>二、提交成果</h2><table><tr><th>成果名称</th><th colspan="2">提交要求</th></tr><tr><td>调研报告</td><td>PDF</td><td>附现场照片</td></tr></table><p>请注明调研日期。</p>',
    )
    data.setData(
      'text/rtf',
      '{\\rtf1{\\pict\\pngblip ' +
        Array.from(atob(bytes), (v) => v.charCodeAt(0).toString(16).padStart(2, '0')).join('') +
        '}}',
    )
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    )
  }, bytes)
  await expect(btn('保存')).toBeDisabled()
  await expect(editor).toContainText('调研报告')
  await editor.locator('p').last().click()
  await page.keyboard.press('End')
  await page.keyboard.insertText('请按时提交。')
  await expect(editor).toContainText('请按时提交')
  release()
  await expect(btn('重试上传')).toBeVisible()
  await shot('retry')
  await btn('重试上传').click()
  const img = editor.locator('.rich-image img')
  await expect(img).toBeVisible()
  await img.click()
  await btn('75%').click()
  await expect(editor.locator('.image-frame')).toHaveCSS('width', /\d+.*px/)
  await shot('image')
  const handle = editor.locator('.grip.br')
  const rect = await handle.boundingBox()
  await page.mouse.move(rect.x + 4, rect.y + 4)
  await page.mouse.down()
  await page.mouse.move(rect.x - 75, rect.y)
  await page.mouse.up()
  await expect(editor.locator('.image-frame')).not.toHaveAttribute('style', /75%/)
  await btn('75%').click()
  await editor.locator('h2').first().click()
  await shot('paste')
  await form.locator('.el-dialog__body').evaluate((el) => {
    el.scrollTop = 0
  })
  if (process.env.RICH_SHOTS)
    await form.screenshot({
      path: '../docs/assets/screenshots/004-assignment-form.png',
      animations: 'disabled',
    })
  await btn('插入表格').click()
  await shot('table', page.locator('.el-popover:visible').last())
  await btn('插入表格').click()
  await expect(page.locator('.table-grid')).toBeHidden()
  await btn('全屏编辑').click()
  await shot('fullscreen')
  await btn('退出全屏').click()
  await btn('学生端预览').click()
  const preview = page.getByRole('dialog', { name: '学生端预览' })
  await expect(preview.locator('img')).toBeVisible()
  await shot('preview', preview)
  await page.keyboard.press('Escape')
  await expect(preview).not.toBeVisible()
  await form.getByRole('button', { name: '取消', exact: true }).click()
  await expect(btn('继续编辑')).toBeVisible()
  await shot('close', page.locator('.el-message-box:visible'))
  await btn('继续编辑').click()
  await btn('保存').click()
  await expect(form).toBeHidden()
  const [saved] = await (
    await request.get('/api/courses/' + course.id + '/assignments', { headers })
  ).json()
  expect(saved.description).toMatch(
    /调研任务[\s\S]*<img [^>]*width="75%"[\s\S]*提交成果[\s\S]*请按时提交/,
  )
  for (const token of [
    'line-height:1.5',
    'font-family:宋体',
    'font-size:16px',
    'text-indent:2em',
    'colspan="2"',
  ])
    expect(saved.description).toContain(token)
  expect(uploads).toBe(2)
})

test('Word 三图顺序、缺图替换、已上传图片替换与通知保存', async ({ page, request }) => {
  const teacher = await actor(request)
  const headers = { Authorization: 'Bearer ' + teacher.token }
  const course = await (
    await request.post('/api/courses', { headers, data: { name: '通知排版核对' } })
  ).json()
  await session(page, teacher, '/teacher/courses/' + course.id)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.getByRole('tab', { name: /^通知/ }).click()
  await button('发布通知').click()
  const dialog = page.getByRole('dialog', { name: '发布通知' })
  await dialog.getByLabel('标题', { exact: true }).fill('调研日程')
  const editor = dialog.locator('.rich-editor-surface')
  await editor.evaluate(
    (el, bytes) => {
      const data = new DataTransfer()
      data.setData(
        'text/html',
        '<p class="MsoHeading1">调研安排</p><p class="MsoListParagraph">1. 到达</p><p class="MsoListParagraph">2. 分组</p><p>上午</p><img src="file:///a.png"><p><span style="background-color:yellow">中午</span></p><img src="file:///b.png"><p>下午</p><img src="file:///c.png"><p>结束</p>',
      )
      // Word also supplies the first clipboard file in RTF. The third slot must stay empty.
      const hex = bytes.map((v) => v.toString(16).padStart(2, '0')).join('')
      data.setData('text/rtf', '{\\rtf1{\\pict\\pngblip ' + hex + '}}')
      for (const name of ['上午.png', '中午.png'])
        data.items.add(new File([new Uint8Array(bytes)], name, { type: 'image/png' }))
      el.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      )
    },
    [...png],
  )
  await expect(editor.locator('ol li')).toHaveCount(2)
  await expect(editor.locator('h1')).toHaveText('调研安排')
  await expect(editor.locator('mark')).toHaveText('中午')
  await expect(editor.locator('.rich-image img')).toHaveCount(2)
  await expect(editor.locator('.rich-image img').nth(1)).toHaveAttribute('alt', '中午.png')
  await expect(button('立刻发布')).toBeDisabled()
  await editor
    .locator('.image-tools input')
    .setInputFiles({ name: '下午.png', mimeType: 'image/png', buffer: png })
  await expect(editor.locator('.rich-image img')).toHaveCount(3)
  await editor.locator('.rich-image img').nth(1).click()
  await button('50%').click()
  await button('靠右').click()
  await editor
    .locator('.image-tools input')
    .setInputFiles({ name: '午间.png', mimeType: 'image/png', buffer: png })
  await expect(editor.locator('.rich-image img')).toHaveCount(3)
  await button('立刻发布').click()
  await expect(dialog).toBeHidden()
  await page.getByRole('heading', { name: '调研日程', exact: true }).click()
  const images = page.locator('.rich-text-content img')
  await expect(images).toHaveCount(3)
  await expect(images.nth(1)).toHaveAttribute('width', '50%')
  await expect(images.nth(1)).toHaveAttribute('align', 'right')
  expect(await images.evaluateAll((items) => items.map((i) => i.alt))).toEqual([
    'Word插图.png',
    '午间.png',
    '下午.png',
  ])
})
