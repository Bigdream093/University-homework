import { Router } from 'express'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { teacherOnly } from '../../_shared/server/shared/base/roles.js'
import { listCourseGroups, createGroup, updateGroup, removeGroup } from './courseGroups.js'

import { getGroupFormation, applyGroupFormationAction } from './formation.js'

const router = Router()
router.get('/courses/:id/group-formation', auth, (req, res) =>
  res.json(getGroupFormation(req.params.id, req.user)),
)
router.post('/courses/:id/group-formation', auth, (req, res) =>
  res.json(applyGroupFormationAction(req.params.id, req.user, req.body)),
)
router.get('/courses/:id/groups', auth, (req, res) =>
  res.json(listCourseGroups(req.params.id, req.user)),
)
router.post('/courses/:id/groups', auth, teacherOnly, (req, res) =>
  res.status(201).json(createGroup(req.params.id, req.user, req.body)),
)
router.put('/groups/:id', auth, teacherOnly, (req, res) =>
  res.json(updateGroup(req.params.id, req.user, req.body)),
)
router.delete('/groups/:id', auth, teacherOnly, (req, res) =>
  res.json(removeGroup(req.params.id, req.user, req.body?.reason)),
)
export default router
