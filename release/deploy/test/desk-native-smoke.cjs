const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const http = require('node:http')
const net = require('node:net')
const { randomUUID, createHash } = require('node:crypto')
const { spawn } = require('node:child_process')
const { createRequire } = require('node:module')
const requireFromSource = createRequire(path.resolve(__dirname, '../../../source/package.json'))
const { chromium } = requireFromSource('@playwright/test')

const args = process.argv.slice(2)
const option = (name) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}
const role = option('--role')
const executable = path.resolve(option('--exe') || '')
if (!['teacher', 'student'].includes(role) || !fs.statSync(executable).isFile())
  throw new Error(
    'Usage from source/: node ../release/deploy/test/desk-native-smoke.cjs --role teacher|student --exe <built exe>',
  )

const runId = randomUUID()
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-native-'))
const configDir = path.join(process.env.APPDATA, 'com.kexu.courseassistant')
const configFile = path.join(configDir, 'settings.json')
const originalSettings = fs.existsSync(configFile) ? fs.readFileSync(configFile) : null
const downloadsDir = option('--downloads') || path.join(os.homedir(), 'Downloads')
const body = Buffer.alloc(512 * 1024)
for (let index = 0; index < body.length; index++) body[index] = index % 251
const received = []
const intervals = new Set()
let child
let browser
let server
let alternateServer
let nativePage
let nativeOutput = ''
const nativeEvents = []
let nativeDebugPort

async function until(read, predicate = Boolean, timeout = 30000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const value = await read()
    if (predicate(value)) return value
    await new Promise((resolve) => setTimeout(resolve, 75))
  }
  throw new Error('Native smoke check timed out')
}

async function freePort() {
  const probe = net.createServer()
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const port = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
  return port
}

async function main() {
  server = http.createServer((request, response) => {
    received.push({ url: request.url, headers: request.headers })
    if (request.url === '/api/health') {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      return response.end('{"ok":true}')
    }
    if (request.url === '/api/auth/login') {
      let data = ''
      request.on('data', chunk => { data += chunk })
      request.on('end', () => {
        const saved = JSON.parse(data)
        const ok = saved.username === 'native-' + runId && saved.password === 'native-fixture-password'
        response.writeHead(ok ? 200 : 401, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify({ok}))
      })
      return
    }
    if (request.url === '/api/auth/session') {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      return response.end(JSON.stringify({ id: 1, role }))
    }
    if (request.method === 'POST') {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      return response.end('{}')
    }
    if (!request.url.startsWith('/api/')) {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return response.end(
        '<!doctype html><title>Native smoke fixture</title><script>window.bridgeAtStartup=Boolean(window.kexuDesktop&&window.mohenDesktop)</script><h1>Native bridge fixture</h1>',
      )
    }
    const offset = Number(request.headers.range?.match(/^bytes=(\d+)-$/)?.[1] || 0)
    response.writeHead(offset ? 206 : 200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': body.length - offset,
      ETag: '"native-fixture-v1"',
      'Accept-Ranges': 'bytes',
      ...(offset
        ? {
            'Content-Range': `bytes ${offset}-${body.length - 1}/${body.length}`,
          }
        : {}),
    })
    let position = offset
    const timer = setInterval(() => {
      const end = Math.min(position + 8192, body.length)
      response.write(body.subarray(position, end))
      position = end
      if (position === body.length) response.end()
    }, 35)
    intervals.add(timer)
    response.on('close', () => {
      clearInterval(timer)
      intervals.delete(timer)
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const serverUrl = `http://127.0.0.1:${server.address().port}`
  const debugPort = await freePort()
  nativeDebugPort = debugPort
  fs.mkdirSync(configDir, { recursive: true })
  child = spawn(executable, ['--connection-settings'], {
    cwd: path.dirname(executable),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: path.join(temporary, 'webview'),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${debugPort} --remote-debugging-address=127.0.0.1`,
    },
  })
  child.stdout.on('data', (value) => {
    nativeOutput += value.toString()
  })
  child.stderr.on('data', (value) => {
    nativeOutput += value.toString()
  })
  child.on('error', (error) => {
    console.error(error.message)
  })
  browser = await until(async () => {
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`)
    } catch {
      return null
    }
  })
  browser.on('disconnected', () => nativeEvents.push('browser-disconnected'))
  const pages = () => browser.contexts().flatMap((context) => context.pages())
  const setup = await until(() => pages().find((page) => page.url().includes('setup.html')))
  await setup.waitForLoadState('domcontentloaded')
  await setup.getByRole('button', { name: '恢复默认地址' }).waitFor()
  await setup.locator('#server-url').fill(serverUrl)
  await setup.locator('#save').click()
  const page = await until(async () => {
    const business = pages().find((candidate) => candidate.url().startsWith(serverUrl))
    if (business) return business
    const error = await setup.locator('#status.error').textContent({timeout: 200}).catch(() => '')
    if (error) throw new Error('服务器设置失败：' + error)
    return null
  })
  nativePage = page
  page.on('close', () => nativeEvents.push('page-closed'))
  page.on('crash', () => nativeEvents.push('page-crashed'))
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) nativeEvents.push('navigation:' + frame.url())
  })
  await page.waitForLoadState('domcontentloaded')
  assert.equal(await page.evaluate(() => window.bridgeAtStartup), true)
  assert.match(
    await page.evaluate(() => navigator.userAgent),
    /CourseAssistant\/\d+\.\d+\.\d+/,
  )
  const settings = await page.evaluate(() => window.kexuDesktop.getSettings())
  assert.equal(settings.serverUrl, serverUrl)
  const denied = await page.evaluate(async () => {
    try {
      await window.__TAURI__.core.invoke('save_server', {
        input: 'http://127.0.0.1:1',
      })
      return false
    } catch {
      return true
    }
  })
  assert.equal(denied, true)
  const credential = {
    username: `native-${runId}`,
    password: 'native-fixture-password',
    remember: true,
  }
  await page.evaluate((value) => window.kexuDesktop.saveCredentials(value), credential)
  const saved = await page.evaluate(() => window.kexuDesktop.getSavedCredentials())
  assert.equal(saved.available, true)
  assert.equal(saved.status, 'saved')
  assert.equal(saved.credentials.username, credential.username)
  assert.equal('password' in saved.credentials, false)

  const login = await page.evaluate(name => window.kexuDesktop.loginWithSavedPassword(name), credential.username)
  assert.deepEqual(login, {status: 200, data: {ok:true}})

  alternateServer = http.createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    response.end('<!doctype html><title>Alternate credential origin</title>')
  })
  await new Promise((resolve) => alternateServer.listen(0, '127.0.0.1', resolve))
  const alternateUrl = `http://127.0.0.1:${alternateServer.address().port}`
  const switchOrigin = async (url) => {
    fs.writeFileSync(configFile, JSON.stringify({ serverUrl: url }))
    await page.goto(url)
  }
  const replacement = {
    ...credential,
    username: `${credential.username}-replacement`,
    password: 'native-replacement-password',
  }
  try {
    await switchOrigin(alternateUrl)
    const isolated = await page.evaluate(() => window.kexuDesktop.getSavedCredentials())
    assert.deepEqual(isolated, { available: true, status: 'empty', credentials: null })
    await page.evaluate((value) => window.kexuDesktop.saveCredentials(value), replacement)
    await switchOrigin(serverUrl)
    assert.deepEqual(await page.evaluate(() => window.kexuDesktop.getSavedCredentials()), saved)
    await page.evaluate((value) => window.kexuDesktop.saveCredentials(value), replacement)
    const latest = await page.evaluate(() => window.kexuDesktop.getSavedCredentials())
    assert.equal(latest.credentials.username, replacement.username)
    assert.equal('password' in latest.credentials, false)
  } finally {
    try {
      await switchOrigin(alternateUrl)
      await page.evaluate(
        (username) => window.kexuDesktop.clearCredentials(username),
        replacement.username,
      )
    } finally {
      await switchOrigin(serverUrl)
    }
  }

  await page.evaluate(() => window.kexuDesktop.clearCredentials())
  assert.equal(
    (await page.evaluate(() => window.kexuDesktop.getSavedCredentials())).credentials,
    null,
  )

  const invoke = (command, args = {}) =>
    page.evaluate(({ command, args }) => window.__TAURI__.core.invoke(command, args), {
      command,
      args,
    })
  const task = (id) =>
    invoke('list_downloads').then((views) => views.find((view) => view.requestId === id))
  const filename = `course-assistant-native-${runId}.bin`
  const payload = {
    requestId: `native-${randomUUID()}`,
    endpoint: '/api/materials/1/file',
    token: 'native-first',
    fileName: filename,
    fileSize: body.length,
  }
  await invoke('start_download', { payload })
  await until(
    () => task(payload.requestId),
    (view) => view?.loaded > 0,
  )
  await invoke('pause_download', { requestId: payload.requestId })
  const paused = await until(
    () => task(payload.requestId),
    (view) => view?.state === 'paused',
  )
  assert.ok(paused.loaded > 0 && paused.loaded < body.length)
  await invoke('resume_download', {
    requestId: payload.requestId,
    token: 'native-resumed',
  })
  await until(
    () => task(payload.requestId),
    (view) => view?.state === 'completed',
  )
  const downloaded = fs.readFileSync(path.join(downloadsDir, filename))
  assert.equal(
    createHash('sha256').update(downloaded).digest('hex'),
    createHash('sha256').update(body).digest('hex'),
  )
  assert.ok(
    received.some(
      (request) =>
        request.headers.range && request.headers.authorization === 'Bearer native-resumed',
    ),
  )
  assert.equal(
    (await invoke('pause_download', { requestId: payload.requestId })).state,
    'completed',
  )
  await invoke('dismiss_download', { requestId: payload.requestId })

  const cancelled = {
    ...payload,
    requestId: `native-${randomUUID()}`,
    fileName: `course-assistant-native-${runId}-cancel.bin`,
  }
  await invoke('start_download', { payload: cancelled })
  await until(
    () => task(cancelled.requestId),
    (view) => view?.loaded > 0,
  )
  await invoke('pause_download', { requestId: cancelled.requestId })
  await until(
    () => task(cancelled.requestId),
    (view) => view?.state === 'paused',
  )
  assert.equal(
    (await invoke('cancel_download', { requestId: cancelled.requestId })).state,
    'cancelled',
  )
  await invoke('dismiss_download', { requestId: cancelled.requestId })
  assert.ok(
    !fs.readdirSync(downloadsDir).some((name) => name.includes(runId) && name.endsWith('.part')),
  )
  await assert.rejects(
    invoke('start_download', {
      payload: {
        ...payload,
        requestId: `native-${randomUUID()}`,
        endpoint: 'https://example.org/file',
      },
    }),
  )
  if (role === 'student') {
    await assert.rejects(
      invoke('start_download', {
        payload: {
          ...payload,
          requestId: `native-${randomUUID()}`,
          endpoint: '/api/submissions/1/package',
        },
      }),
    )
  }
  const report = {
    role,
    version: settings.version,
    earlyBridge: true,
    setup: true,
    credentials: true,
    credentialOriginIsolation: true,
    pauseResume: true,
    byteIntegrity: true,
    cancelPaused: true,
    roleGate: true,
    downloadsBytes: downloaded.length,
  }
  if (args.includes('--report'))
    fs.writeFileSync(option('--report'), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report))
}

main()
  .catch(async (error) => {
    console.error(error)
    console.error(
      JSON.stringify({
        nativeExitCode: child?.exitCode,
        nativeSignal: child?.signalCode,
        nativeOutput,
        nativeEvents,
        connected: browser?.isConnected(),
        pages: browser?.contexts().flatMap((context) => context.pages().map((page) => page.url())),
      }),
    )
    try {
      console.error(
        JSON.stringify(await (await fetch(`http://127.0.0.1:${nativeDebugPort}/json/list`)).json()),
      )
    } catch {}
    process.exitCode = 1
  })
  .finally(async () => {
    await nativePage?.evaluate(() => window.kexuDesktop?.clearCredentials()).catch(() => {})
    await browser?.close().catch(() => {})
    child?.kill()
    for (const timer of intervals) clearInterval(timer)
    alternateServer?.closeAllConnections()
    if (alternateServer) await new Promise((resolve) => alternateServer.close(resolve))
    server?.closeAllConnections()
    if (server) await new Promise((resolve) => server.close(resolve))
    if (originalSettings) fs.writeFileSync(configFile, originalSettings)
    else if (fs.existsSync(configFile)) fs.unlinkSync(configFile)
    if (fs.existsSync(downloadsDir)) {
      for (const name of fs.readdirSync(downloadsDir).filter((name) => name.includes(runId)))
        fs.unlinkSync(path.join(downloadsDir, name))
    }
  })
