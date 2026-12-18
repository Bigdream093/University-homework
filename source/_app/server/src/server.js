// Evaluate the lease before loading any module that opens or migrates SQLite.
import { instanceLease } from './runtime/instanceGuard.js'
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { buildInfo } from './buildInfo.js'
import './database/db.js'
import authRoutes from '../../../001-identity/server/authRoutes.js'
import courseRoutes from '../../../002-courses/server/courseApi.js'
import assignmentApi from '../../../004-assignments/server/assignmentApi.js'
import submissionApi, { submissionUploadRoutes } from '../../../005-submissions/server/submissionApi.js'
import gradingApi, { sendExcellentList } from '../../../006-grading/server/gradingApi.js'
import summaryRoutes, { gradeImportRoutes, sendCourseSummary } from '../../../007-summary/server/summaryRoutes.js'
import packageApi from '../../../_shared/server/shared/files/download/packageApi.js'
import noticeRoutes from '../../../008-notices/server/routes.js'
import materialRoutes, { materialUploadRoutes } from '../../../009-materials/server/routes.js'
import groupApi from '../../../003-groups/server/groupApi.js'
import studentRoutes, { studentImportRoutes } from '../../../002-courses/server/members/studentApi.js'
import courseCopyRoutes from '../../../002-courses/server/courseCopyApi.js'
import extensionApi from '../../../004-assignments/server/extensions/extensionApi.js'
import previewApi from '../../../_shared/server/shared/files/preview/previewApi.js'
import editorImageRoutes, { editorImageUploadRoutes } from '../../../_shared/server/shared/files/editor/routes.js'
import { createDownloadApi } from '../../../_shared/server/shared/files/download/downloadApi.js'
import uploadSessionApi, { uploadChunkRoutes } from '../../../_shared/server/shared/files/upload/uploadSessionApi.js'
import { recoverApplicationState, startBackgroundMaintenance } from './runtime/maintenance.js'
import { errorHandler } from '../../../_shared/server/shared/base/errorMiddleware.js'

import { cspHeaders, reportCspViolation } from '../../../_shared/server/shared/base/csp.js'

import { clientPolicy } from '../../../_shared/server/shared/base/limits.js'
export const app = express()
app.disable('x-powered-by')
if (config.trustProxyHops > 0) app.set('trust proxy', config.trustProxyHops)
app.use(cspHeaders())
if (config.corsOrigins.length) app.use(cors({ origin: config.corsOrigins }))
else if (process.env.NODE_ENV !== 'production') app.use(cors())
app.post(
  '/api/security/csp-report',
  express.json({ type: 'application/csp-report', limit: '8kb' }),
  reportCspViolation,
)
app.use(express.json({ limit: '2mb' }))
app.use('/api', (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
  if (Array.isArray(req.body)) return res.status(400).json({ message: '请求体必须为 JSON 对象' })
  const hasBody = Boolean(req.get('transfer-encoding')) || Number(req.get('content-length')) > 0
  if (req.body === undefined && !hasBody) req.body = {}
  next()
})
app.use('/api', studentImportRoutes, gradeImportRoutes, editorImageUploadRoutes, materialUploadRoutes, submissionUploadRoutes, uploadChunkRoutes)
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.body === undefined)
    return res.status(415).json({ message: '此接口需要 application/json 请求体' })
  next()
})
app.get('/api/client-policy', (_req, res) =>
  res.json({ ...clientPolicy, materialUploadMaxBytes: config.materialUploadMaxBytes }),
)
const tzOk = process.env.TZ === 'Asia/Shanghai'
if (!tzOk && process.env.NODE_ENV !== 'test') console.warn('建议设置 TZ=Asia/Shanghai')
app.get('/api/health', (_req, res) =>
  res.json({
    ok: true,
    version: buildInfo.version,
    build: buildInfo,
    timezone: 'Asia/Shanghai',
    tz_configured: tzOk,
  }),
)
app.use('/api/auth', authRoutes)
app.use(
  '/api',
  courseRoutes,
  studentRoutes,
  assignmentApi,
  submissionApi,
  gradingApi,
  summaryRoutes,
  packageApi,
  noticeRoutes,
  materialRoutes,
  groupApi,
  extensionApi,
  courseCopyRoutes,
  previewApi,
  editorImageRoutes,
  createDownloadApi({ sendCourseSummary, sendExcellentList }),
  uploadSessionApi,
)
app.use('/api', (_req, res) => res.status(404).json({ message: '接口不存在' }))

if (fs.existsSync(config.webDist)) {
  app.use(express.static(config.webDist))
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(config.webDist, 'index.html')))
}
app.use(errorHandler)

export function configureHttpServer(server) {
  server.requestTimeout = config.uploadRequestTimeoutMs
  return server
}

export function closeHttpServer(server, forceAfterMs = 10_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => server.closeAllConnections(), forceAfterMs)
    timer.unref()
    server.close((error) => {
      clearTimeout(timer)
      if (error) reject(error)
      else resolve()
    })
  })
}

export function startApplicationMaintenance(server) {
  if (!instanceLease) return
  recoverApplicationState()
  const maintenanceTimers = startBackgroundMaintenance()
  server.once('close', () => {
    for (const timer of maintenanceTimers) clearInterval(timer)
    instanceLease.release()
  })
  server.once('error', instanceLease.release)
}

if (instanceLease && import.meta.main) {
  const server = configureHttpServer(
    app.listen(config.port, () => console.log(`课程助手已启动：http://localhost:${config.port}`)),
  )
  startApplicationMaintenance(server)
  let shuttingDown = false
  const shutdown = async () => {
    if (shuttingDown) return
    shuttingDown = true
    try {
      // Let aborted streams finish cleaning up before the exit hook releases the lease.
      await closeHttpServer(server)
    } catch (error) {
      console.error('停止 HTTP 服务失败', error.message)
      process.exitCode = 1
    }
  }
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
}
