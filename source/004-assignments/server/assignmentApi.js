import { Router } from 'express'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { teacherOnly } from '../../_shared/server/shared/base/roles.js'
import { listCourseAssignments } from './assignmentList.js'
import {
  assignmentRoster,
  listGroupSnapshots,
  setGroupSubmitter,
  saveGroupSnapshot,
} from './groupSnapshots.js'
import {
  createAssignment,
  updateAssignment,
  removeAssignment,
  publishAssignment,
  closeAssignment,
  moveAssignment,
} from './assignmentWrites.js'

import { getAssignmentDetail } from '../../_shared/server/shared/business/assignmentDetail.js'

import { courseAccess, fail } from '../../_shared/server/shared/business/access.js'
import { questionDefinitionError } from '../../_shared/server/shared/business/submissions/requiredAnswers.js'
import { LIMITS } from '../../_shared/server/shared/base/limits.js'
import { assignmentView } from '../../_shared/server/shared/business/responseViews.js'

const router = Router()
router.get('/courses/:id/assignment-roster', auth, teacherOnly, (req, res) =>
  res.json(assignmentRoster(req.params.id, req.user)),
)
router.post('/courses/:id/required-questions/validate', auth, teacherOnly, (req, res) => {
  courseAccess(req.params.id, req.user, { write: true, teacher: true })
  if (!Array.isArray(req.body.questions)) fail(400, '题目清单无效')
  const serialized = JSON.stringify({
    kind: 'required-questions',
    version: 1,
    questions: req.body.questions,
  })
  const error = questionDefinitionError(serialized)
  if (error || serialized.length > LIMITS.requiredAnswer)
    fail(400, error || '题目与规范总内容不能超过20000字')
  res.json({ questions: req.body.questions })
})
router.get('/courses/:id/assignments', auth, (req, res) =>
  res.json(listCourseAssignments(req.params.id, req.user).map(assignmentView)),
)
router.get('/assignments/:id', auth, (req, res) =>
  res.json(getAssignmentDetail(req.params.id, req.user)),
)
router.post('/courses/:id/assignments', auth, teacherOnly, (req, res) =>
  res.status(201).json(assignmentView(createAssignment(req.params.id, req.user, req.body))),
)
router.put('/assignments/:id', auth, teacherOnly, (req, res) =>
  res.json(assignmentView(updateAssignment(req.params.id, req.user, req.body))),
)
router.delete('/assignments/:id', auth, teacherOnly, (req, res) =>
  res.json(removeAssignment(req.params.id, req.user)),
)
router.get('/assignments/:id/groups', auth, (req, res) =>
  res.json(listGroupSnapshots(req.params.id, req.user)),
)
router.post('/assignments/:id/groups/snapshot', auth, teacherOnly, (req, res) =>
  res.json(saveGroupSnapshot(req.params.id, req.user, req.body?.group_ids)),
)
router.put('/assignment-groups/:id/submitter', auth, teacherOnly, (req, res) =>
  res.json(setGroupSubmitter(req.params.id, req.user, req.body.submitter_id)),
)
router.post('/assignments/:id/publish', auth, teacherOnly, (req, res) =>
  res.json(publishAssignment(req.params.id, req.user)),
)
router.post('/assignments/:id/close', auth, teacherOnly, (req, res) =>
  res.json(closeAssignment(req.params.id, req.user)),
)
router.post('/assignments/:id/move', auth, teacherOnly, (req, res) =>
  res.json(moveAssignment(req.params.id, req.user, req.body.direction)),
)
export default router
