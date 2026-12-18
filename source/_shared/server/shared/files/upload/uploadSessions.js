import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { Transform, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { db } from '../../../../../_app/server/src/database/db.js'
import { config } from '../../../../../_app/server/src/config.js'
import { DEFAULT_ASSIGNMENT_FILE_MAX_MB, LIMITS, CHUNK_BYTES } from '../../base/limits.js'
import {
  assignmentAccess,
  courseAccess,
  fail,
  idValue,
  subjectFor,
  textValue,
} from '../../business/access.js'
import { allowedUploadName, safeName } from '../fileRules.js'
import { nowText } from '../../base/time.js'
import { httpError } from '../../base/httpError.js'
import { readJsonObject } from '../../base/readJson.js'
import { promoteUpload, queueCleanup } from '../storage/service.js'
import { normalizeStorageKey, resolveUploadPath, toStorageKey } from '../storage/paths.js'
import { preparePreview } from '../preview/service.js'
import { checkSubmissionMode, saveSubmission } from '../../business/submissions/submissionSave.js'
import {
  currentSubmission,
  recoverSubmissionResult,
  studentView,
} from '../../business/submissions/submissionQueries.js'
import { resubmissionRule } from '../../business/submissions/submitPermissions.js'
import { materialView, saveMaterialSession } from '../../business/materials/service.js'
import { answerInput, requiredAnswerError } from '../../business/submissions/requiredAnswers.js'
import { fileSizeAllowed, previewCountAllowed, previewFileAllowed } from '../fileRules.js'

import { acquireWriter, hasWriter, stopReceiving } from './uploadLocks.js'
import { logUpload } from './uploadLogger.js'
import {
  getOperationStatus,
  rememberSubmissionSession,
  submissionSessionKind,
} from './requestTracking.js'

const DISK_RESERVE_BYTES = 256 * 1024 * 1024
const activeCompletions = new Set()
const future = () => db.prepare("SELECT datetime('now','+08:00','+24 hours') value").get().value
const sessionDirectory = (id) => path.join(config.uploadDir, '.staging', 'sessions', id)

function ensureDiskSpace(directory, needed) {
  const stat = fs.statfsSync(directory, { bigint: true }),
    available = stat.bavail * stat.bsize
  if (available < BigInt(needed) + BigInt(DISK_RESERVE_BYTES))
    throw httpError(507, '服务器存储空间不足，上传进度已保留，请联系管理员清理空间后继续', {
      expose: true,
    })
}

function sessionFiles(id) {
  return db
    .prepare(
      'SELECT id,file_role,sort_order,original_name,declared_size,uploaded_bytes,mime_type,state FROM upload_session_files WHERE session_id=? ORDER BY sort_order,id',
    )
    .all(id)
}
function view(row) {
  const metadata = readJsonObject(row.metadata_json)
  const result = row.state === 'succeeded' ? completedResult(row) : null
  return {
    ...row,
    metadata: metadata || {},
    ...(metadata ? {} : { metadata_json: null }),
    ...(result ? { result_json: JSON.stringify(result) } : {}),
    files: sessionFiles(row.id),
  }
}

function completedResult(session) {
  const cached = readJsonObject(session.result_json)
  if (cached?.id) return cached
  const role = session.kind === 'submission' ? 'source' : 'file'
  const file = db
    .prepare(
      "SELECT temporary_path FROM upload_session_files WHERE session_id=? AND file_role=? AND state='ready'",
    )
    .get(session.id, role)
  if (file?.temporary_path) {
    const key = file.temporary_path
    if (session.kind === 'submission') {
      const recovered = recoverSubmissionResult(session, key)
      if (recovered) return recovered
    } else {
      const material = db
        .prepare('SELECT id FROM materials WHERE course_id=? AND file_url=?')
        .get(session.course_id, key)
      if (material) return materialView(material.id)
    }
  }
  fail(409, '上传已保存，但结果记录无法读取。请在作业提交记录或课程资料中确认，避免重复上传', {
    publicCode: 'UPLOAD_RESULT_UNAVAILABLE',
  })
}
function owned(id, user) {
  const row = db
    .prepare('SELECT * FROM upload_sessions WHERE id=? AND actor_id=?')
    .get(String(id || ''), user.id)
  if (!row) fail(404, '上传会话不存在')
  if (row.expires_at <= nowText())
    fail(410, '上传会话已过期，请重新开始', { publicCode: 'UPLOAD_SESSION_EXPIRED' })
  return row
}
function targetWhere(item) {
  if (item.kind === 'submission')
    return ['kind=? AND assignment_id=?', ['submission', item.assignmentId]]
  if (item.mode === 'update') return ['kind=? AND material_id=?', ['material', item.materialId]]
  return ['kind=? AND course_id=? AND mode=?', ['material', item.courseId, 'create']]
}
function discardSessionFiles(id, reason) {
  const paths = db
    .prepare('SELECT temporary_path FROM upload_session_files WHERE session_id=?')
    .all(id)
    .map((file) => file.temporary_path)
  db.prepare('DELETE FROM upload_sessions WHERE id=?').run(id)
  queueCleanup(paths, reason)
}
function sessionIsBusy(id) {
  return activeCompletions.has(id) || hasWriter(id)
}
function queueCancelledFiles(id) {
  if (sessionIsBusy(id)) return
  const row = db
    .prepare("SELECT last_error FROM upload_sessions WHERE id=? AND state='cancelled'")
    .get(id)
  if (!row) return
  if (['放弃的分片上传', '取消分片上传'].includes(row.last_error))
    return discardSessionFiles(id, row.last_error)
  const paths = db
    .prepare(
      "SELECT f.temporary_path FROM upload_session_files f JOIN upload_sessions s ON s.id=f.session_id WHERE s.id=? AND s.state='cancelled'",
    )
    .pluck()
    .all(id)
  queueCleanup(paths, '课程归档，取消分片上传')
}
export function cancelCourseUploads(courseId) {
  const sessions = db
    .prepare(
      `UPDATE upload_sessions SET state='cancelled',last_error='课程已归档，上传会话已取消',updated_at=?
       WHERE state IN ('uploading','completing') AND
       (course_id=? OR assignment_id IN (SELECT id FROM assignments WHERE course_id=?)) RETURNING id`,
    )
    .pluck()
    .all(nowText(), courseId, courseId)
  for (const id of sessions) {
    queueCancelledFiles(id)
    if (hasWriter(id))
      queueMicrotask(() => {
        if (
          db.open &&
          db.prepare("SELECT 1 FROM upload_sessions WHERE id=? AND state='cancelled'").get(id)
        )
          stopReceiving(id)
      })
  }
}
function retireSession(id, reason) {
  if (!hasWriter(id)) return discardSessionFiles(id, reason)
  db.prepare("UPDATE upload_sessions SET state='cancelled',last_error=? WHERE id=?").run(reason, id)
}
function discardActive(actor, item) {
  const [where, args] = targetWhere(item),
    rows = db
      .prepare(
        `SELECT id,state FROM upload_sessions WHERE actor_id=? AND ${where} AND state IN ('uploading','completing')`,
      )
      .all(actor, ...args)
  for (const row of rows) {
    if (row.state === 'completing') fail(409, '已有上传正在校验并保存，请稍后重试')
    retireSession(row.id, '放弃的分片上传')
  }
  return rows
}
function cleanName(value) {
  const name = safeName(String(value || ''))
  if (!name || name.length > 255) fail(400, '文件名无效')
  return name
}
function declaredFiles(list) {
  if (!Array.isArray(list) || list.length > 11) fail(400, '上传文件清单无效')
  const ids = new Set()
  return list.map((file, index) => {
    const clientId = String(file.client_id || '')
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(clientId) || ids.has(clientId)) fail(400, '文件编号无效')
    ids.add(clientId)
    const size = Number(file.size)
    if (!Number.isSafeInteger(size) || size < 1) fail(400, '文件大小无效')
    return {
      clientId,
      role: String(file.role || ''),
      name: cleanName(file.name),
      size,
      order: Number.isSafeInteger(Number(file.order)) ? Number(file.order) : index,
      mime: String(file.mime || '').slice(0, 200),
    }
  })
}
export function checkSubmission(payload, user, files) {
  if (user.role !== 'student') fail(403, '仅学生可提交作业')
  const assignment = assignmentAccess(payload.assignment_id, user, {
    write: true,
  })
  if (assignment.status !== 'published') fail(400, '作业已关闭')
  checkSubmissionMode(assignment, payload.metadata?.submission_mode, payload.base_version)
  if (String(payload.metadata?.answer_question || '') !== (assignment.required_answer || ''))
    fail(409, '作业必答题目已更新，请刷新页面后确认答案')
  const answerError = requiredAnswerError(
    assignment.required_answer,
    answerInput(assignment.required_answer, payload.metadata?.content),
  )
  if (answerError) fail(400, answerError)
  const subject = subjectFor(assignment, user, { submit: true })
  const current = currentSubmission(assignment, subject, user.id)
  const version = Number(payload.base_version ?? 0)
  if (!Number.isSafeInteger(version) || version < 0) fail(400, '提交版本无效，请刷新页面后重试')
  if (version !== (current?.submit_count || 0))
    fail(409, '本次作业已有新的提交记录，请刷新页面确认后再提交', {
      publicCode: 'SUBMISSION_VERSION_CONFLICT',
    })
  const eligibility = resubmissionRule(current, assignment)
  if (eligibility.error) fail(400, eligibility.error)
  const source = files.filter((file) => file.role === 'source'),
    previews = files.filter((file) => file.role === 'preview')
  if (files.some((file) => !['source', 'preview'].includes(file.role)) || source.length > 1)
    fail(400, '作业文件清单无效')
  if (source.length !== 1) fail(400, '本作业需要上传一个源文件')
  if (
    source[0] &&
    !fileSizeAllowed(source[0].size, assignment.max_file_mb ?? DEFAULT_ASSIGNMENT_FILE_MAX_MB)
  )
    fail(413, '文件超过本作业大小限制')
  if (
    source[0] &&
    !allowedUploadName(source[0].name, {
      extensions: assignment.allowed_extensions?.split(',') || null,
    })
  )
    fail(400, '源文件不符合当前作业要求')
  if (
    !previewCountAllowed(previews.length, {
      required: Boolean(assignment.require_preview_image),
      max: Number(assignment.preview_max_count),
    })
  ) {
    const max = Number(assignment.preview_max_count)
    if (!assignment.require_preview_image && previews.length) fail(400, '本作业不要求预览图')
    fail(400, max === 1 ? '预览图需提交 1 张图片' : `预览图需提交 1–${max} 张图片`)
  }
  if (previews.some((file) => !previewFileAllowed(file.name, file.size)))
    fail(400, '预览图必须为不超过20M的 JPG/PNG')
  return {
    kind: 'submission',
    assignmentId: assignment.id,
    baseVersion: Number(payload.base_version ?? 0),
    metadata: {
      submission_mode: assignment.submission_mode,
      content: payload.metadata?.content || '',
      answer_question: String(payload.metadata?.answer_question || ''),
    },
  }
}
function validateMaterial(payload, user, files) {
  if (user.role !== 'teacher') fail(403, '仅教师可上传课程资料')
  const mode = payload.mode === 'update' ? 'update' : 'create'
  let courseId,
    materialId = null
  if (mode === 'update') {
    materialId = idValue(payload.material_id)
    const material = db.prepare('SELECT course_id FROM materials WHERE id=?').get(materialId)
    if (!material) fail(404, '资料不存在')
    courseAccess(material.course_id, user, { write: true, teacher: true })
    courseId = material.course_id
  } else {
    courseId = courseAccess(payload.course_id, user, {
      write: true,
      teacher: true,
      regularOnly: true,
    }).id
  }
  if (files.length !== 1 || files[0].role !== 'file') fail(400, '请选择一个课程资料文件')
  if (
    files[0].size > config.materialUploadMaxBytes ||
    !allowedUploadName(files[0].name, { material: true })
  )
    fail(400, '课程资料文件不符合上传要求')
  return {
    kind: 'material',
    mode,
    courseId,
    materialId,
    metadata: {
      title: textValue(payload.metadata?.title, '资料标题', LIMITS.materialTitle),
      description: textValue(
        payload.metadata?.description,
        '资料说明',
        LIMITS.materialDescription,
        false,
      ),
    },
  }
}

export function createUploadSession(payload, user) {
  if (!['submission', 'material'].includes(String(payload.kind))) fail(400, '上传类型无效')
  const files = declaredFiles(payload.files),
    item =
      String(payload.kind) === 'submission'
        ? checkSubmission(payload, user, files)
        : validateMaterial(payload, user, files)
  const id = randomUUID(),
    root = path.join(config.uploadDir, '.staging', 'sessions'),
    directory = sessionDirectory(id)
  fs.mkdirSync(root, { recursive: true })
  ensureDiskSpace(
    root,
    files.reduce((sum, file) => sum + file.size, 0),
  )
  fs.mkdirSync(directory)
  let replaced
  try {
    db.transaction(() => {
      replaced = discardActive(user.id, item)
      const at = nowText()
      db.prepare(
        "INSERT INTO upload_sessions(id,actor_id,kind,assignment_id,course_id,material_id,mode,metadata_json,base_version,state,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,'uploading',?,?,?)",
      ).run(
        id,
        user.id,
        item.kind,
        item.assignmentId || null,
        item.courseId || null,
        item.materialId,
        item.mode || null,
        JSON.stringify(item.metadata),
        item.baseVersion || 0,
        at,
        at,
        future(),
      )
      const insert = db.prepare(
        "INSERT INTO upload_session_files(id,session_id,file_role,sort_order,original_name,declared_size,uploaded_bytes,mime_type,temporary_path,state) VALUES(?,?,?,?,?,?,0,?,?,'uploading')",
      )
      for (const file of files) {
        const fileId = randomUUID(),
          target = path.join(directory, fileId)
        fs.writeFileSync(target, '', { flag: 'wx' })
        insert.run(
          fileId,
          id,
          file.role,
          file.order,
          file.name,
          file.size,
          file.mime,
          toStorageKey(target),
        )
      }
    })()
  } catch (error) {
    fs.rmSync(directory, { recursive: true, force: true })
    throw error
  }
  for (const old of replaced) {
    stopReceiving(old.id)
    logUpload('UPLOAD_SESSION_REPLACED', { actor: user.id, session: old.id, next: id })
  }
  logUpload('UPLOAD_SESSION_CREATED', {
    actor: user.id,
    session: id,
    assignment: item.assignmentId,
    course: item.courseId,
  })
  return view(db.prepare('SELECT * FROM upload_sessions WHERE id=?').get(id))
}

export function getUploadSession(id, user) {
  return view(owned(id, user))
}

export function getSubmissionSessionOutcome(assignmentId, user, sessionId) {
  const exact = getOperationStatus(user.id, submissionSessionKind, assignmentId, sessionId)
  if (exact.state === 'succeeded') return exact
  const row = db
    .prepare(
      "SELECT * FROM upload_sessions WHERE id=? AND actor_id=? AND assignment_id=? AND kind='submission'",
    )
    .get(sessionId, user.id, assignmentId)
  if (!row) return { state: 'unknown' }
  if (row.state === 'succeeded') return { state: 'succeeded', result: completedResult(row) }
  if (row.state === 'completing') return { state: 'processing' }
  if (['failed', 'cancelled'].includes(row.state)) return { state: row.state }
  if (row.state === 'uploading')
    return { state: row.expires_at <= nowText() ? 'failed' : 'uploading' }
  return { state: 'unknown' }
}

export async function writeUploadChunk({
  sessionId,
  fileId,
  user,
  range,
  chunkHash,
  stream,
  response,
}) {
  const initial = owned(sessionId, user)
  if (initial.state !== 'uploading')
    fail(409, '上传会话当前不可写入', { publicCode: 'UPLOAD_SESSION_NOT_WRITABLE' })
  const lock = acquireWriter(initial.id, fileId, stream, response)

  let rollback
  try {
    const file = db
      .prepare('SELECT * FROM upload_session_files WHERE id=? AND session_id=?')
      .get(fileId, initial.id)
    if (!file) fail(404, '上传文件不存在')
    // temporary_path 在库内保存为相对存储键；写入分片前解析回本机绝对路径。
    const filePath = resolveUploadPath(file.temporary_path)
    if (!filePath)
      fail(410, '上传临时文件丢失，请取消后重新开始上传', { publicCode: 'UPLOAD_FILE_LOST' })
    const match = String(range || '').match(/^bytes (\d+)-(\d+)\/(\d+)$/)
    if (!match) fail(400, 'Content-Range 无效')
    const start = Number(match[1]),
      end = Number(match[2]),
      total = Number(match[3]),
      length = end - start + 1
    if (total !== file.declared_size || length < 1 || length > CHUNK_BYTES || end >= total)
      fail(400, '分片范围无效')
    if (!/^[a-f0-9]{64}$/i.test(String(chunkHash || ''))) fail(400, '分片摘要无效')
    ensureDiskSpace(path.dirname(filePath), length)
    const stat = await fs.promises.stat(filePath)
    if (stat.size > file.uploaded_bytes) await fs.promises.truncate(filePath, file.uploaded_bytes)
    if (stat.size < file.uploaded_bytes)
      fail(410, '上传临时文件不完整，请取消后重新开始上传', { publicCode: 'UPLOAD_FILE_LOST' })
    const duplicate =
      start === file.last_chunk_offset &&
      length === file.last_chunk_length &&
      String(chunkHash).toLowerCase() === file.last_chunk_sha256
    if (start !== file.uploaded_bytes && !duplicate)
      fail(409, `上传位置已变化，请从 ${file.uploaded_bytes} 继续`, {
        publicCode: 'UPLOAD_OFFSET_CHANGED',
      })
    // The writer lock covers both streaming and rollback. Only the DB offset is committed.
    if (!duplicate) rollback = () => fs.promises.truncate(filePath, start)
    let bytes = 0
    const hash = createHash('sha256')
    const meter = new Transform({
      transform(chunk, _encoding, done) {
        lock.progress(chunk.length)
        bytes += chunk.length
        if (bytes > length) return done(httpError(400, '分片超过声明大小'))
        hash.update(chunk)
        done(null, chunk)
      },
    })
    lock.signal.throwIfAborted()
    try {
      const destination = duplicate
        ? new Writable({
            write(_chunk, _encoding, done) {
              done()
            },
          })
        : fs.createWriteStream(filePath, { flags: 'r+', start })
      await pipeline(stream, meter, destination, {
        signal: lock.signal,
      })
    } catch (error) {
      if (
        lock.signal.aborted &&
        (error.name === 'AbortError' ||
          error.code === 'ECONNRESET' ||
          error.code === 'ERR_STREAM_PREMATURE_CLOSE')
      )
        throw lock.signal.reason
      throw error
    }
    lock.finishReceiving()
    lock.signal.throwIfAborted()
    const digest = hash.digest('hex')
    if (bytes !== length || digest !== String(chunkHash).toLowerCase())
      fail(400, '分片长度或摘要不一致')
    if (owned(sessionId, user).state !== 'uploading')
      fail(409, '上传会话当前不可写入', { publicCode: 'UPLOAD_SESSION_NOT_WRITABLE' })
    if (duplicate) return { uploaded_bytes: file.uploaded_bytes, replayed: true }
    const uploaded = end + 1,
      state = uploaded === total ? 'uploaded' : 'uploading'
    const changed = db
      .prepare(
        "UPDATE upload_session_files SET uploaded_bytes=?,last_chunk_offset=?,last_chunk_length=?,last_chunk_sha256=?,state=? WHERE id=? AND uploaded_bytes=? AND EXISTS (SELECT 1 FROM upload_sessions WHERE id=upload_session_files.session_id AND state='uploading')",
      )
      .run(uploaded, start, length, digest, state, file.id, start).changes
    if (!changed) {
      fail(409, '上传位置已变化，请查询后继续', { publicCode: 'UPLOAD_OFFSET_CHANGED' })
    }
    rollback = null
    db.prepare('UPDATE upload_sessions SET updated_at=?,expires_at=? WHERE id=?').run(
      nowText(),
      future(),
      initial.id,
    )
    return { uploaded_bytes: uploaded, state }
  } finally {
    try {
      await rollback?.()
    } finally {
      lock.release()
      queueCancelledFiles(initial.id)
    }
  }
}

function metadataFor(session, override) {
  const current = readJsonObject(session.metadata_json)
  if (!current && (!override || typeof override !== 'object' || Array.isArray(override)))
    fail(409, '上传进度仍保留，请重新提供作业或资料信息后继续', {
      publicCode: 'UPLOAD_METADATA_REQUIRED',
    })
  const value = { ...current, ...override }
  if (session.kind === 'submission')
    return {
      submission_mode: current?.submission_mode ?? value.submission_mode,
      content: value.content || '',
      answer_question: String(value.answer_question || ''),
    }
  return {
    title: textValue(value.title, '资料标题', LIMITS.materialTitle),
    description: textValue(value.description, '资料说明', LIMITS.materialDescription, false),
  }
}
function storedFile(row) {
  const stored = resolveUploadPath(row.temporary_path) || ''
  return {
    path: stored,
    storageKey: normalizeStorageKey(row.temporary_path),
    originalname: row.original_name,
    size: row.declared_size,
    mimetype: row.mime_type || undefined,
  }
}

export async function completeUploadSession(id, user, metadata) {
  const session = owned(id, user)
  if (session.state === 'succeeded') return completedResult(session)
  if (session.state === 'failed') fail(410, session.last_error || '上传会话已失败，请重新提交')
  if (session.state === 'cancelled') fail(409, session.last_error || '上传会话已取消')
  if (session.state !== 'uploading') fail(409, '上传会话正在处理或已经结束')
  if (sessionIsBusy(session.id))
    fail(409, '分片仍在写入，请稍后重试', { publicCode: 'UPLOAD_CHUNK_BUSY' })
  const files = db
    .prepare('SELECT * FROM upload_session_files WHERE session_id=? ORDER BY sort_order,id')
    .all(session.id)
  if (files.some((file) => file.uploaded_bytes !== file.declared_size))
    fail(409, '文件尚未全部上传')
  // Complete 时重新走创建校验，确保老师中途修改要求后仍按最新规则执行。
  const declared = files.map((file, index) => ({
    clientId: file.id,
    role: file.file_role,
    name: file.original_name,
    size: file.declared_size,
    order: index,
    mime: file.mime_type,
  }))
  const finalMetadata = metadataFor(session, metadata)
  if (session.kind === 'submission')
    checkSubmission(
      {
        assignment_id: session.assignment_id,
        base_version: session.base_version,
        metadata: finalMetadata,
        files: [],
      },
      user,
      declared,
    )
  else
    validateMaterial(
      {
        mode: session.mode,
        course_id: session.course_id,
        material_id: session.material_id,
        metadata: finalMetadata,
        files: [],
      },
      user,
      declared,
    )
  db.prepare(
    "UPDATE upload_sessions SET state='completing',metadata_json=?,updated_at=? WHERE id=?",
  ).run(JSON.stringify(finalMetadata), nowText(), session.id)
  const promoted = [],
    generated = []
  activeCompletions.add(session.id)
  try {
    for (const row of files) {
      if (row.state !== 'ready') {
        const file = storedFile(row)
        promoteUpload(file, `${session.kind}/${session.assignment_id || session.course_id}`)
        row.temporary_path = file.storageKey
        row.state = 'ready'
        promoted.push(file.storageKey)
        db.prepare("UPDATE upload_session_files SET temporary_path=?,state='ready' WHERE id=?").run(
          file.storageKey,
          row.id,
        )
      }
    }
    const finish = (result) => {
      const updated = db
        .prepare(
          "UPDATE upload_sessions SET state='succeeded',result_json=?,last_error=NULL,completed_at=?,updated_at=? WHERE id=? AND state='completing'",
        )
        .run(
          JSON.stringify(session.kind === 'submission' ? studentView(result) : result),
          nowText(),
          nowText(),
          session.id,
        )
      if (!updated.changes) fail(409, '上传会话已取消')
      if (session.kind === 'submission') rememberSubmissionSession(session, studentView(result))
    }
    let result
    if (session.kind === 'submission') {
      const source = files.find((file) => file.file_role === 'source')
      const previewRows = files.filter((file) => file.file_role === 'preview')
      const previews = []
      for (const row of previewRows) {
        const preview = await preparePreview(storedFile(row))
        previews.push(preview)
        if (preview.thumbnailPath) generated.push(preview.thumbnailPath)
      }
      if (owned(session.id, user).state !== 'completing') fail(409, '上传会话已取消')
      result = studentView(
        saveSubmission({
          assignment: { id: session.assignment_id },
          studentId: user.id,
          sourceFile: source ? storedFile(source) : null,
          previewFiles: previews,
          content: finalMetadata.content,
          answerQuestion: finalMetadata.answer_question,
          expectedMode: finalMetadata.submission_mode,
          baseVersion: session.base_version,
          afterSave: finish,
        }),
      )
    } else {
      result = saveMaterialSession({
        session,
        user,
        file: storedFile(files[0]),
        metadata: finalMetadata,
        onSaved: finish,
      })
    }
    fs.rmSync(sessionDirectory(session.id), { recursive: true, force: true })
    return result
  } catch (error) {
    if (
      db.prepare('SELECT state FROM upload_sessions WHERE id=?').get(session.id)?.state ===
      'cancelled'
    ) {
      queueCleanup(generated, '课程归档，取消分片上传')
    } else if (error.status && error.status < 500) {
      db.prepare(
        "UPDATE upload_sessions SET state='failed',last_error=?,updated_at=? WHERE id=? AND state='completing'",
      ).run(error.message, nowText(), session.id)
      queueCleanup([...promoted, ...generated], '分片上传终检失败')
      fs.rmSync(sessionDirectory(session.id), { recursive: true, force: true })
    } else
      db.prepare(
        "UPDATE upload_sessions SET state='uploading',last_error=?,updated_at=? WHERE id=? AND state='completing'",
      ).run('服务器处理失败，可重试', nowText(), session.id)
    throw error
  } finally {
    activeCompletions.delete(session.id)
    queueCancelledFiles(session.id)
  }
}

export function cancelUploadSession(id, user) {
  const session = owned(id, user)
  if (session.state === 'succeeded') fail(409, '已完成的上传不能取消')
  if (session.state === 'completing') fail(409, '文件正在校验并保存，不能取消')
  if (activeCompletions.has(session.id)) fail(409, '文件正在保存')
  retireSession(session.id, '取消分片上传')
  stopReceiving(session.id)
  if (!hasWriter(session.id))
    fs.rmSync(sessionDirectory(session.id), { recursive: true, force: true })
  logUpload('UPLOAD_SESSION_CANCELLED', { actor: user.id, session: session.id })

  return { cancelled: true }
}

export function purgeUploadSessions() {
  const rows = db
    .prepare(
      "SELECT id FROM upload_sessions WHERE expires_at<=datetime('now','+08:00') AND state<>'succeeded'",
    )
    .all()
  for (const row of rows) {
    if (sessionIsBusy(row.id)) continue
    discardSessionFiles(row.id, '过期分片上传')
    fs.rmSync(sessionDirectory(row.id), { recursive: true, force: true })
  }
  db.prepare(
    "DELETE FROM upload_sessions WHERE state IN ('succeeded','failed','cancelled') AND updated_at<=datetime('now','+08:00','-7 days')",
  ).run()
  return rows.length
}

export function recoverUploadSessions() {
  db.prepare(
    "UPDATE upload_sessions SET state='uploading',last_error='服务器已重启，可继续完成上传' WHERE state='completing'",
  ).run()
  const cancelled = db
    .prepare("SELECT id FROM upload_sessions WHERE state='cancelled'")
    .pluck()
    .all()
  for (const id of cancelled) queueCancelledFiles(id)
  purgeUploadSessions()
}
