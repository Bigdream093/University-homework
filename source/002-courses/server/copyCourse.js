import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { db } from '../../_app/server/src/database/db.js'
import { config } from '../../_app/server/src/config.js'
import { runTrackedOperation } from '../../_shared/server/shared/files/upload/requestTracking.js'
import { queueCleanup } from '../../_shared/server/shared/files/storage/service.js'
import { resolveUploadPath, toStorageKey } from '../../_shared/server/shared/files/storage/paths.js'
import { nowText } from '../../_shared/server/shared/base/time.js'
import { imageIds } from '../../_shared/server/shared/base/content.js'
import { storedFilename } from '../../_shared/server/shared/files/storage/filename.js'
import { placeholders } from '../../_app/server/src/database/sql.js'
import { stagedFilePaths } from '../../_shared/server/shared/files/storage/stagedFiles.js'
import { fail } from '../../_shared/server/shared/business/access.js'

export async function copyCourse(
  request,
  course,
  { name, code, semester, includeMaterials, includeAssignments },
) {
  const materials = includeMaterials
    ? db.prepare('SELECT * FROM materials WHERE course_id=? ORDER BY id').all(course.id)
    : []
  const assignments = includeAssignments
    ? db
        .prepare("SELECT * FROM assignments WHERE course_id=? AND (?=1 OR work_mode<>'group')")
        .all(course.id, course.group_enabled)
    : []
  const referencedImageIds = new Set(
    assignments
      .filter((assignment) => assignment.description_format === 'html')
      .flatMap((assignment) => [...imageIds(assignment.description)]),
  )
  const imageIdsToCopy = [...referencedImageIds]
  const imageCopies = imageIdsToCopy.length
    ? db
        .prepare(`SELECT * FROM editor_images WHERE id IN (${placeholders(imageIdsToCopy)})`)
        .all(...imageIdsToCopy)
        .map((image) => ({ image, id: randomUUID() }))
    : []
  const staged = [],
    renamed = [],
    stagedImages = [],
    renamedImages = []
  let temporaryDirectory = null

  try {
    return await runTrackedOperation(
      request,
      'course-copy',
      course.id,
      () => {
        const at = nowText()
        const newCourseId = db
          .prepare(
            'INSERT INTO courses(name,code,description,teacher_id,semester,daily_ratio,final_ratio,grade_absent_mode,created_at,copied_from_id,course_type,group_enabled) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
          )
          .run(
            name,
            code,
            course.description,
            request.user.id,
            semester,
            course.daily_ratio,
            course.final_ratio,
            course.grade_absent_mode,
            at,
            course.id,
            course.course_type,
            course.group_enabled,
          ).lastInsertRowid
        const directory = path.join(config.uploadDir, 'copies', String(newCourseId))
        if (stagedImages.length || staged.length) fs.mkdirSync(directory, { recursive: true })
        if (stagedImages.length) {
          for (const item of stagedImages) {
            const target = path.join(directory, storedFilename(item.staged, item.id))
            fs.renameSync(item.staged, target)
            renamedImages.push(target)
            db.prepare(
              'INSERT INTO editor_images(id,course_id,uploader_id,file_url) VALUES(?,?,?,?)',
            ).run(item.id, newCourseId, request.user.id, toStorageKey(target))
          }
        }
        for (const source of assignments) {
          let description = source.description
          for (const item of imageCopies)
            description = description.replaceAll(
              `/api/editor-images/${item.image.id}`,
              `/api/editor-images/${item.id}`,
            )
          db.prepare(
            "INSERT INTO assignments(course_id,title,description,type,total_score,allow_resubmit_count,submission_mode,max_file_mb,work_mode,group_submit_policy,allowed_extensions,require_preview_image,preview_max_count,description_format,required_answer,assignment_summary,counts_toward_grade,grade_weight,is_final,status,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?,?)",
          ).run(
            newCourseId,
            source.title,
            description,
            'document',
            source.total_score,
            source.allow_resubmit_count,
            source.submission_mode,
            source.max_file_mb,
            source.work_mode,
            source.group_submit_policy,
            source.allowed_extensions,
            source.require_preview_image,
            source.preview_max_count,
            source.description_format,
            source.required_answer,
            source.assignment_summary,
            source.counts_toward_grade,
            source.grade_weight,
            0, // 复制的作业都是草稿，发布后由教师指定期末作业。
            source.sort_order,
            at,
            at,
          )
        }
        if (staged.length) {
          for (const item of staged) {
            const target = path.join(directory, storedFilename(item.staged))
            fs.renameSync(item.staged, target)
            renamed.push(target)
            db.prepare(
              'INSERT INTO materials(course_id,teacher_id,title,description,file_url,file_name,file_size,file_type,created_at,sort_order) VALUES(?,?,?,?,?,?,?,?,?,?)',
            ).run(
              newCourseId,
              request.user.id,
              item.material.title,
              item.material.description,
              toStorageKey(target),
              item.material.file_name,
              item.material.file_size,
              item.material.file_type,
              at,
              item.material.sort_order,
            )
          }
        }
        return {
          id: newCourseId,
          message: '课程复制成功；作业均为草稿，学生和历史数据未复制',
        }
      },
      () => {
        // 附件复制放在数据库事务之外，避免长时间占用写锁阻塞其他请求。
        for (const original of materials) {
          const source = resolveUploadPath(original.file_url, {
            mustExist: true,
          })
          if (!source) fail(409, '原课程有缺失的资料，请修复后再复制')
          if (!temporaryDirectory) {
            temporaryDirectory = path.join(config.uploadDir, 'copies-tmp', randomUUID())
            fs.mkdirSync(temporaryDirectory, { recursive: true })
          }
          const target = path.join(temporaryDirectory, storedFilename(source))
          fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL)
          staged.push({ material: original, staged: target })
        }
        for (const { image, id } of imageCopies) {
          const source = resolveUploadPath(image.file_url, { mustExist: true })
          if (!source) fail(409, '原课程有缺失的正文图片，请修复后再复制')
          if (!temporaryDirectory) {
            temporaryDirectory = path.join(config.uploadDir, 'copies-tmp', randomUUID())
            fs.mkdirSync(temporaryDirectory, { recursive: true })
          }
          const target = path.join(temporaryDirectory, storedFilename(source, id))
          fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL)
          stagedImages.push({ id, staged: target })
        }
      },
    )
  } catch (error) {
    const leftovers = [
      ...staged.map((item) => item.staged),
      ...stagedImages.map((item) => item.staged),
      ...renamed,
      ...renamedImages,
    ]
    if (leftovers.length) queueCleanup(stagedFilePaths(leftovers), '复制课程失败')
    if (temporaryDirectory)
      try {
        fs.rmSync(temporaryDirectory, { recursive: true, force: true })
      } catch {}
    throw error
  }
}
