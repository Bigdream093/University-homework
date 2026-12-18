import { Router } from 'express'
import { auth } from '../../base/requireAuth.js'
import { teacherOnly } from '../../base/roles.js'
import { sendAssignmentZip, sendSubmissionZip } from './packageService.js'

const router = Router()

router.get('/assignments/:id/package', auth, teacherOnly, async (req, res) =>
  sendAssignmentZip(
    req.params.id,
    req.user.id,
    res,
    req.query.ids === undefined
      ? undefined
      : typeof req.query.ids === 'string'
        ? req.query.ids.split(',').map(Number)
        : [],
  ),
)
router.get('/submissions/:id/package', auth, teacherOnly, async (req, res) =>
  sendSubmissionZip(req.params.id, req.user, false, res),
)
router.get('/group-submissions/:id/package', auth, teacherOnly, async (req, res) =>
  sendSubmissionZip(req.params.id, req.user, true, res),
)

export default router
