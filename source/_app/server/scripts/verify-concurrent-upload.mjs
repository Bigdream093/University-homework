import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import request from 'supertest'
import { createHash } from 'node:crypto'
import {
  CHUNK_BYTES,
  ASSIGNMENT_FILE_SIZE_OPTIONS_MB,
} from '../../../_shared/server/shared/base/limits.js'

const chunked = process.env.LOAD_CHUNKED === '1'
const students = Number(process.env.LOAD_STUDENTS || 30)
const fileMb = Number(process.env.LOAD_FILE_MB || 500)
if (!Number.isSafeInteger(students) || students < 1 || students > 100)
  throw new Error('LOAD_STUDENTS must be an integer from 1 to 100')
if (!Number.isSafeInteger(fileMb) || fileMb < 1 || fileMb > 1024)
  throw new Error('LOAD_FILE_MB must be an integer from 1 to 1024')

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'course-assistant-concurrent-upload-'))
process.env.NODE_ENV = 'test'
process.env.TZ = 'Asia/Shanghai'
process.env.JWT_SECRET = 'concurrent-upload-test-only'
process.env.DATA_DIR = temporaryDirectory
process.env.UPLOAD_DIR = path.join(temporaryDirectory, 'uploads')

let db
let progressTimer
try {
  const { app } = await import('../src/server.js')
  db = (await import('../src/database/db.js')).db
  const fixture = path.join(temporaryDirectory, `${fileMb}mb.zip`),
    fd = fs.openSync(fixture, 'w')
  if (!chunked) fs.ftruncateSync(fd, fileMb * 1024 * 1024)
  fs.closeSync(fd)
  const bearer = (token) => `Bearer ${token}`
  const teacher = (
    await request(app)
      .post('/api/auth/login')
      .send({ username: 'teacher', password: '123456' })
      .expect(200)
  ).body.token
  const course = (
    await request(app)
      .post('/api/courses')
      .set('Authorization', bearer(teacher))
      .send({ name: 'Concurrent upload verification' })
      .expect(201)
  ).body
  const assignment = (
    await request(app)
      .post(`/api/courses/${course.id}/assignments`)
      .set('Authorization', bearer(teacher))
      .send({
        title: 'Concurrent upload verification',
        assignment_summary: 'Verify that simultaneous file submissions complete independently.',
        status: 'published',
        max_file_mb: ASSIGNMENT_FILE_SIZE_OPTIONS_MB.find((limit) => limit >= fileMb),
        allow_resubmit_count: 0,
      })
      .expect(201)
  ).body
  const tokens = []
  for (let index = 0; index < students; index++) {
    const username = `load-${String(index).padStart(3, '0')}`
    const added = await request(app)
      .post(`/api/courses/${course.id}/students`)
      .set('Authorization', bearer(teacher))
      .send({ username, name: `Load student ${index}` })
    if (added.status !== 201)
      throw new Error(`Student setup ${index} failed: ${added.status} ${added.text}`)
    const login = await request(app).post('/api/auth/login').send({ username, password: '123456' })
    if (login.status !== 200) throw new Error(`Student login ${index} failed: ${login.status}`)
    tokens.push(login.body.token)
  }

  console.log(`START students=${students} file_mb=${fileMb} temp=${temporaryDirectory}`)
  const delay = monitorEventLoopDelay({ resolution: 10 })
  delay.enable()
  let peakRss = process.memoryUsage().rss,
    running = true
  const rssTimer = setInterval(() => {
    peakRss = Math.max(peakRss, process.memoryUsage().rss)
  }, 20)
  const healthLatencies = []
  const healthProbe = (async () => {
    while (running) {
      const started = performance.now()
      await request(app).get('/api/health')
      healthLatencies.push(performance.now() - started)
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  })()
  function stagedFiles() {
    const directory = path.join(process.env.UPLOAD_DIR, '.staging')
    const sizes = []
    try {
      for (const name of fs.readdirSync(directory, { recursive: true })) {
        const stat = fs.statSync(path.join(directory, name), { throwIfNoEntry: false })
        if (stat?.isFile()) sizes.push(stat.size)
      }
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    return sizes
  }
  progressTimer = setInterval(() => {
    const bytes = stagedFiles().reduce((sum, value) => sum + value, 0)
    console.log(
      `PROGRESS staged_mib=${Math.round(bytes / 1024 / 1024)} rss_mb=${Math.round(process.memoryUsage().rss / 1024 / 1024)}`,
    )
  }, 10_000)

  const size = fileMb * 1024 ** 2
  const block = chunked ? Buffer.alloc(CHUNK_BYTES, 73) : null
  const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
  const fullHash = chunked && digest(block)
  async function submitChunks(token, index) {
    const auth = bearer(token)
    const { body: session } = await request(app)
      .post('/api/upload-sessions')
      .set('Authorization', auth)
      .send({
        kind: 'submission',
        assignment_id: assignment.id,
        base_version: 0,
        files: [{ client_id: 'source', role: 'source', name: 'load-' + index + '.zip', size }],
      })
      .expect(201)
    const url = '/api/upload-sessions/' + session.id
    for (let offset = 0; offset < size;) {
      const bytes = block.subarray(0, Math.min(CHUNK_BYTES, size - offset))
      const end = offset + bytes.length
      const send = () =>
        request(app)
          .put(url + '/files/' + session.files[0].id + '/chunk')
          .set('Authorization', auth)
          .set('Content-Type', 'application/octet-stream')
          .set('Content-Range', 'bytes ' + offset + '-' + (end - 1) + '/' + size)
          .set('X-Chunk-SHA256', bytes.length === CHUNK_BYTES ? fullHash : digest(bytes))
          .send(bytes)
          .expect(200)
      const result = await send()
      if (result.body.uploaded_bytes !== end) throw Error('Unexpected chunk offset')
      if (offset < size / 2 && end >= size / 2) {
        // Replay one acknowledged chunk as if the response had been lost.
        if (!(await send()).body.replayed) throw Error('Duplicate chunk not recognized')
        const status = await request(app).get(url).set('Authorization', auth).expect(200)
        if (status.body.files[0].uploaded_bytes !== end) throw Error('Incorrect resumed offset')
      }
      offset = end
    }
    const result = await request(app)
      .post(url + '/complete')
      .set('Authorization', auth)
      .send({})
      .expect(200)
    if (!result.body.receipt_no || result.body.submit_count !== 1)
      throw Error('Missing or duplicate receipt')
    return result
  }
  const started = performance.now()
  const jobs = tokens.map((token, index) => {
    const requestStarted = performance.now()
    return (
      chunked
        ? submitChunks(token, index)
        : request(app)
            .post(`/api/assignments/${assignment.id}/submit`)
            .set('Authorization', bearer(token))
            .set('Idempotency-Key', `load-submit-${index}`)
            .attach('file', fixture)
    )
      .then((response) => ({
        status: response.status,
        ms: performance.now() - requestStarted,
        message: response.body?.message || '',
      }))
      .catch((error) => ({
        status: 0,
        ms: performance.now() - requestStarted,
        message: error.message,
      }))
  })
  const results = await Promise.all(jobs),
    elapsed = performance.now() - started
  running = false
  await healthProbe
  clearInterval(rssTimer)
  clearInterval(progressTimer)
  progressTimer = null
  delay.disable()
  const percentile = (values, percentileRank) => {
    const sorted = [...values].sort((leftValue, rightValue) => leftValue - rightValue)
    return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * percentileRank) - 1)] || 0
  }
  const statusCounts = {}
  for (const result of results) statusCounts[result.status] = (statusCounts[result.status] || 0) + 1
  const submissionCount = db
    .prepare('SELECT count(*) n FROM submissions WHERE assignment_id=?')
    .get(assignment.id).n
  const receiptCount = db
    .prepare('SELECT count(*) n FROM submission_receipts WHERE assignment_id=?')
    .get(assignment.id).n
  const failures = results.filter((result) => result.status !== (chunked ? 200 : 201))
  if (failures.length || submissionCount !== students || receiptCount !== students)
    process.exitCode = 1
  const staging = stagedFiles()
  if (staging.length) process.exitCode = 1
  if (chunked) {
    const { resolveUploadPath } =
      await import('../../../_shared/server/shared/files/storage/paths.js')
    for (const row of db
      .prepare('SELECT file_url FROM submissions WHERE assignment_id=?')
      .all(assignment.id)) {
      if (fs.statSync(resolveUploadPath(row.file_url)).size !== size)
        throw Error('Stored file size mismatch')
    }
  }
  console.log(
    JSON.stringify(
      {
        students,
        chunked,
        file_mb_each: fileMb,
        total_mb: students * fileMb,
        status_counts: statusCounts,
        elapsed_seconds: Number((elapsed / 1000).toFixed(2)),
        aggregate_mib_per_second: Number(((students * fileMb) / (elapsed / 1000)).toFixed(1)),
        submit_ms: {
          p50: Math.round(
            percentile(
              results.map((result) => result.ms),
              0.5,
            ),
          ),
          p95: Math.round(
            percentile(
              results.map((result) => result.ms),
              0.95,
            ),
          ),
          max: Math.round(
            percentile(
              results.map((result) => result.ms),
              1,
            ),
          ),
        },
        health_ms: {
          samples: healthLatencies.length,
          p95: Math.round(percentile(healthLatencies, 0.95)),
          max: Math.round(percentile(healthLatencies, 1)),
        },
        event_loop_ms: {
          p99: Number((delay.percentile(99) / 1e6).toFixed(1)),
          max: Number((delay.max / 1e6).toFixed(1)),
        },
        peak_rss_mb: Math.round(peakRss / 1024 / 1024),
        submissions: db
          .prepare('SELECT count(*) n FROM submissions WHERE assignment_id=?')
          .get(assignment.id).n,
        receipts: db
          .prepare('SELECT count(*) n FROM submission_receipts WHERE assignment_id=?')
          .get(assignment.id).n,
        staging_files: staging.length,
        failures,
      },
      null,
      2,
    ),
  )
} finally {
  if (progressTimer) clearInterval(progressTimer)
  try {
    db?.close()
  } catch {}
  const resolvedTemporaryDirectory = path.resolve(temporaryDirectory),
    systemTemporaryRoot = path.resolve(os.tmpdir())
  if (
    path.dirname(resolvedTemporaryDirectory) === systemTemporaryRoot &&
    path.basename(resolvedTemporaryDirectory).startsWith('course-assistant-concurrent-upload-')
  )
    fs.rmSync(resolvedTemporaryDirectory, { recursive: true, force: true })
}
