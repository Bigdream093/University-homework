import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { buildInfo } from './buildInfo.js'
import './database/db.js'
import authRoutes from './modules/identity/authRoutes.js'
import courseRoutes from './modules/courses/courseApi.js'
import assignmentApi from './modules/assignments/assignmentApi.js'
import submissionApi from './modules/submissions/submissionApi.js'
import gradingApi from './modules/grading/gradingApi.js'
import summaryRoutes from './modules/grading/summaryRoutes.js'
import packageApi from './shared/files/download/packageApi.js'
import noticeRoutes from './modules/notices/routes.js'
import materialRoutes from './modules/materials/routes.js'
import groupApi from './modules/courses/groups/groupApi.js'
import studentRoutes from './modules/courses/members/studentApi.js'
import courseCopyRoutes from './modules/courses/courseCopyApi.js'
import extensionApi from './modules/assignments/extensions/extensionApi.js'
import previewApi from './shared/files/preview/previewApi.js'
import editorImageRoutes from './shared/files/editor/routes.js'
import downloadApi from './shared/files/download/downloadApi.js'
import uploadSessionApi from './shared/files/upload/uploadSessionApi.js'
import { acquireInstanceLease } from './runtime/instanceLease.js'
import { recoverApplicationState, startBackgroundMaintenance } from './runtime/maintenance.js'
import { errorHandler } from './shared/base/errorMiddleware.js'

import { cspHeaders, reportCspViolation } from './shared/base/csp.js'

import { clientPolicy } from './shared/base/limits.js'
import { contentSummary } from './shared/base/content.js'
import {
  requiredQuestions,
  requiredAnswerValues,
} from './shared/business/submissions/requiredAnswers.js'
import { clientFileName } from './shared/files/fileRules.js'

function clientView(value, parent = {}) {
  if (Array.isArray(value)) return value.map((item) => clientView(item, parent))
  if (!value || typeof value !== 'object' || Buffer.isBuffer(value)) return value
  const context = { ...parent, ...value }
  const result = Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, clientView(item, context)]),
  )
  if ('required_answer' in value)
    result.required_questions = requiredQuestions(value.required_answer)
  if ('answer_question' in value) {
    result.required_questions = requiredQuestions(value.answer_question)
    result.answer_values = requiredAnswerValues(value.answer_question, value.content)
  }
  if ('file_name' in value) {
    result.display_file_name = clientFileName(context, value)
  }
  if ('description' in value)
    result.description_summary = contentSummary(value.description, value.description_format)
  if ('summary' in value && typeof value.summary === 'string')
    result.summary_text = contentSummary(value.summary, value.content_format)
  return result
}

export const app = express()
app.use((_req, res, next) => {
  const send = res.json.bind(res)
  res.json = (value) => send(clientView(value))
  next()
})
app.disable('x-powered-by')
if (config.trustProxyHops > 0) app.set('trust proxy', config.trustProxyHops)
app.use(cspHeaders())
// 白名单非空时按配置限制来源；未配置则保持原有宽松行为（同源部署无需任何跨域配置）。
app.use(config.corsOrigins.length ? cors({ origin: config.corsOrigins }) : cors())
app.post(
  '/api/security/csp-report',
  express.json({ type: 'application/csp-report', limit: '8kb' }),
  reportCspViolation,
)
app.use(express.json({ limit: '2mb' }))
app.get('/api/client-policy', (_req, res) => res.json(clientPolicy))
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
  downloadApi,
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

if (process.env.NODE_ENV !== 'test') {
  const instanceLease = acquireInstanceLease(config.dataDir)
  process.once('exit', instanceLease.release)
  recoverApplicationState()
  startBackgroundMaintenance()
  const server = configureHttpServer(
    app.listen(config.port, () =>
      console.log(`作业管理App已启动：http://localhost:${config.port}`),
    ),
  )
  const shutdown = () =>
    server.close(() => {
      instanceLease.release()
      process.exit(0)
    })
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
  server.once('error', instanceLease.release)
}
