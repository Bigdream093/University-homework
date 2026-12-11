import { Router } from 'express'
import { auth } from '../../../_shared/server/shared/base/requireAuth.js'
import { studentOnly, teacherOnly } from '../../../_shared/server/shared/base/roles.js'
import {
  requestExtension,
  listExtensions,
  withdrawExtension,
  reviewExtension,
} from '../../../_shared/server/shared/business/assignmentDeadlines.js'

const router = Router()
router.get('/assignments/:id/extensions', auth, (req, res) =>
  res.json(listExtensions(req.params.id, req.user)),
)
router.post('/assignments/:id/extensions', auth, studentOnly, (req, res) =>
  res.status(201).json(requestExtension(req.params.id, req.user, req.body)),
)
router.post('/extensions/:id/withdraw', auth, studentOnly, (req, res) =>
  res.json(withdrawExtension(req.params.id, req.user)),
)
router.post('/extensions/:id/decision', auth, teacherOnly, (req, res) =>
  res.json(reviewExtension(req.params.id, req.user, req.body)),
)
export default router
