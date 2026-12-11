import { Router } from 'express'
import { allowMultipartBody } from '../../_shared/server/shared/base/requestBody.js'
import { db } from '../../_app/server/src/database/db.js'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import { teacherOnly } from '../../_shared/server/shared/base/roles.js'
import { uploadSingle } from '../../_shared/server/shared/files/upload/multipartUpload.js'
import { courseAccess, fail, idValue } from '../../_shared/server/shared/business/access.js'
import {
  deleteMaterial,
  materialAccess,
  materialResponse,
  moveMaterial,
  saveMaterial,
} from '../../_shared/server/shared/business/materials/service.js'
import {
  runTrackedOperation,
  getOperationStatus,
} from '../../_shared/server/shared/files/upload/requestTracking.js'
import { queueCleanup } from '../../_shared/server/shared/files/storage/service.js'
import {
  serveMaterialFile,
  recordCompletedResumableDownload,
} from '../../_shared/server/shared/business/materials/files.js'
import { config } from '../../_app/server/src/config.js'
const router = Router()
export const materialUploadRoutes = Router()
function limitMaterialUpload(req, _res, next) {
  req.uploadLimit = config.materialUploadMaxBytes
  req.uploadKind = 'material'
  req.uploadLabel = '课程资料'
  next()
}
router.get('/courses/:id/materials', auth, (req, res) => {
  const course = courseAccess(req.params.id, req.user, { regularOnly: true })
  res.json(
    db
      .prepare(
        'SELECT m.id,m.title,m.description,m.file_name,m.file_size,m.file_type,m.created_at,COALESCE((SELECT SUM(download_count) FROM material_downloads d WHERE d.material_id=m.id),0) download_count FROM materials m WHERE m.course_id=? ORDER BY m.sort_order,m.id',
      )
      .all(course.id)
      .map(materialResponse),
  )
})
router.post('/materials/:id/move', auth, teacherOnly, (req, res) => {
  const moved = moveMaterial(idValue(req.params.id), req.user, req.body?.direction)
  res.json({ moved })
})
materialUploadRoutes.post(
  '/courses/:id/materials',
  allowMultipartBody,
  auth,
  teacherOnly,
  (req, res, next) => {
    const course = courseAccess(req.params.id, req.user, { write: true, regularOnly: true })
    res.locals.materialCourseId = course.id
    next()
  },
  limitMaterialUpload,
  uploadSingle,
  async (req, res) => {
    try {
      const courseId = res.locals.materialCourseId
      const data = await runTrackedOperation(req, 'material-create', courseId, () =>
        saveMaterial({
          mode: 'create',
          courseId,
          user: req.user,
          file: req.file,
          metadata: req.body,
        }),
      )
      res.status(data.replayed ? 200 : 201).json(data)
    } catch (error) {
      if (req.file) queueCleanup([req.file.path], '失败上传')
      throw error
    }
  },
)
materialUploadRoutes.put(
  '/materials/:id',
  allowMultipartBody,
  auth,
  teacherOnly,
  (req, res, next) => {
    materialAccess(req.params.id, req.user, { write: true, teacher: true })
    next()
  },
  limitMaterialUpload,
  uploadSingle,
  async (req, res) => {
    try {
      const materialRecord = materialAccess(req.params.id, req.user, {
          write: true,
          teacher: true,
        }),
        data = await runTrackedOperation(req, 'material-update', materialRecord.id, () =>
          saveMaterial({
            mode: 'update',
            courseId: materialRecord.course_id,
            materialId: materialRecord.id,
            user: req.user,
            file: req.file,
            metadata: req.body,
          }),
        )
      res.json(data)
    } catch (error) {
      if (req.file) queueCleanup([req.file.path], '失败上传')
      throw error
    }
  },
)
router.get('/courses/:id/material-upload-status/:key', auth, teacherOnly, (req, res) => {
  const course = courseAccess(req.params.id, req.user)
  res.json(getOperationStatus(req.user.id, 'material-create', course.id, req.params.key))
})
router.get('/materials/:id/upload-status/:key', auth, teacherOnly, (req, res) => {
  const materialRecord = materialAccess(req.params.id, req.user, {
    teacher: true,
  })
  res.json(getOperationStatus(req.user.id, 'material-update', materialRecord.id, req.params.key))
})
router.delete('/materials/:id', auth, teacherOnly, (req, res) => {
  deleteMaterial(idValue(req.params.id), req.user)
  res.json({ message: '资料已删除' })
})
router.get('/materials/:id/downloads', auth, teacherOnly, (req, res) => {
  const materialRecord = materialAccess(req.params.id, req.user, {
    teacher: true,
  })
  res.json(
    db
      .prepare(
        'SELECT u.username,u.name,d.download_count,d.first_downloaded_at,d.last_downloaded_at FROM material_downloads d JOIN users u ON u.id=d.student_id WHERE material_id=? ORDER BY d.last_downloaded_at DESC',
      )
      .all(materialRecord.id),
  )
})
router.get('/materials/:id/file', auth, (req, res, next) =>
  serveMaterialFile(idValue(req.params.id), req.user, res, req, next),
)
// 桌面端断点下载在文件成功落盘后调用，按凭证编号去重只计一次。
router.post('/materials/:id/download-completed', auth, (req, res) => {
  const materialRecord = materialAccess(req.params.id, req.user)
  if (req.user.role !== 'student') fail(403, '只登记学生下载')
  const counted = !!recordCompletedResumableDownload(
    materialRecord.id,
    req.user.id,
    String(req.body?.download_id || ''),
  )
  res.json({ message: counted ? '下载已记录' : '该下载已登记过', counted })
})
export default router
