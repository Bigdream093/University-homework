import { Router } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../../../../../_app/server/src/config.js'
import { db } from '../../../../../_app/server/src/database/db.js'
import { auth } from '../../base/requireAuth.js'
import { httpError } from '../../base/httpError.js'
import { courseAccess, fail, idValue } from '../../business/access.js'
import { materialAccess } from '../../business/materials/service.js'
import { serveMaterialFile } from '../../business/materials/files.js'
import { selectionIds, sendAssignmentZip, sendSubmissionZip } from './packageService.js'
import { serveSubmissionFile } from '../../business/submissions/submissionFiles.js'
import { submissionAccess } from '../../business/submissions/submissionQueries.js'
import { ticketUser } from '../../base/ticketUser.js'

const kinds = new Set([
  'material',
  'submission-file',
  'submission-package',
  'assignment-package',
  'course-summary',
  'excellent-list',
])

function descriptor(body = {}) {
  const kind = String(body.kind || '')
  if (!kinds.has(kind)) fail(400, '下载类型无效')
  return {
    kind,
    ...(kind === 'assignment-package' && body.ids !== undefined
      ? { ids: selectionIds(body.ids) }
      : {}),
    ...(kind === 'course-summary' && body.detail === true ? { detail: true } : {}),
    id: idValue(body.id),
    group: Boolean(body.group),
    historyId:
      body.historyId === undefined || body.historyId === null ? null : idValue(body.historyId),
  }
}

function checkDownloadAccess(item, user) {
  if (item.kind === 'material') {
    materialAccess(item.id, user)
    return
  }
  if (item.kind === 'submission-file') {
    const context = submissionAccess(item.id, user, item.group)
    if (item.historyId !== null) {
      const found = db
        .prepare(
          `SELECT 1 FROM ${context.history} WHERE id=? AND ${context.foreign}=? AND file_state IN ('available','online')`,
        )
        .get(item.historyId, context.row.id)
      if (!found) fail(404, '原文件已替换或不可用')
    }
    return
  }
  if (user.role !== 'teacher') fail(403, '仅教师可下载')
  if (item.kind === 'course-summary') return courseAccess(item.id, user)
  if (item.kind === 'submission-package') {
    submissionAccess(item.id, user, item.group)
    return
  }
  const assignment = db
    .prepare(
      'SELECT a.* FROM assignments a JOIN courses c ON c.id=a.course_id WHERE a.id=? AND c.teacher_id=?',
    )
    .get(item.id, user.id)
  if (!assignment) fail(404, '作业不存在')
  return assignment
}

function issueTicket(req, res) {
  const item = descriptor(req.body)
  checkDownloadAccess(item, req.user)
  const ticket = jwt.sign(
    {
      purpose: 'file-download',
      userId: req.user.id,
      authVersion: Number(req.user.auth_version || 0),
      item,
    },
    config.jwtSecret,
    { expiresIn: '5m' },
  )
  res.json({ url: `/api/download-files/${ticket}` })
}

export function createDownloadApi({ sendCourseSummary, sendExcellentList }) {
  const router = Router()
  router.post('/downloads/ticket', auth, issueTicket)
  router.get('/download-files/:ticket', createDownloadHandler(sendCourseSummary, sendExcellentList))
  return router
}

function createDownloadHandler(sendCourseSummary, sendExcellentList) {
  return async function downloadFile(req, res, next) {
    try {
      const payload = jwt.verify(req.params.ticket, config.jwtSecret)
      if (payload.purpose !== 'file-download') fail(401, '下载凭证无效')
      const user = ticketUser(payload.userId, payload.authVersion, '下载凭证已失效，请重新下载')
      const item = descriptor(payload.item)
      const resource = checkDownloadAccess(item, user)
      if (item.kind === 'excellent-list') return await sendExcellentList(res, resource)
      if (item.kind === 'course-summary') return await sendCourseSummary(res, resource, item.detail)
      if (item.kind === 'material') return serveMaterialFile(item.id, user, res, req, next)
      if (item.kind === 'submission-file')
        return serveSubmissionFile({
          submissionId: item.id,
          historyId: item.historyId,
          group: item.group,
          user,
          res,
          next,
        })
      if (item.kind === 'submission-package')
        return await sendSubmissionZip(item.id, user, item.group, res)
      return await sendAssignmentZip(item.id, user.id, res, item.ids)
    } catch (error) {
      if (error.status) next(error)
      else if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name))
        next(httpError(401, '下载凭证已失效，请重新下载'))
      else next(error)
    }
  }
}
