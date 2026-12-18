import { logUpload } from './uploadLogger.js'
import { Router } from 'express'
import { auth } from '../../base/requireAuth.js'
import {
  cancelUploadSession,
  completeUploadSession,
  createUploadSession,
  getUploadSession,
  writeUploadChunk,
} from './uploadSessions.js'
import { httpError } from '../../base/httpError.js'

const router = Router()
export const uploadChunkRoutes = Router()
router.post('/upload-sessions', auth, (req, res) =>
  res.status(201).json(createUploadSession(req.body, req.user)),
)
router.get('/upload-sessions/:id', auth, (req, res) =>
  res.json(getUploadSession(req.params.id, req.user)),
)
uploadChunkRoutes.put('/upload-sessions/:id/files/:fileId/chunk', auth, async (req, res) => {
  if (req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/octet-stream')
    throw httpError(415, '分片必须使用 application/octet-stream')
  const result = await writeUploadChunk({
    sessionId: req.params.id,
    fileId: req.params.fileId,
    user: req.user,
    range: req.get('Content-Range'),
    chunkHash: req.get('X-Chunk-SHA256'),
    stream: req,
    response: res,
  })
  res.json(result)
})
router.post('/upload-sessions/:id/complete', auth, async (req, res) => {
  const result = await completeUploadSession(req.params.id, req.user, req.body?.metadata)
  logUpload('UPLOAD_SESSION_COMPLETED', { actor: req.user.id, session: req.params.id })
  res.json(result)
})
router.delete('/upload-sessions/:id', auth, (req, res) =>
  res.json(cancelUploadSession(req.params.id, req.user)),
)
export default router
