import { logUpload } from '../files/upload/uploadLogger.js'
export function errorHandler(err, req, res, _next) {
  const multerMessages = {
    LIMIT_PART_COUNT: '上传内容部分过多',
    LIMIT_FILE_SIZE: '上传文件超过大小限制',
    LIMIT_FILE_COUNT: '上传文件数量过多',
    LIMIT_FIELD_KEY: '上传字段名称过长',
    LIMIT_FIELD_VALUE: '上传字段内容过长',
    LIMIT_FIELD_COUNT: '上传字段数量过多',
    LIMIT_UNEXPECTED_FILE: '上传文件字段无效',
  }
  const multerError = typeof err.code === 'string' && err.code.startsWith('LIMIT_')
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : multerError ? 400 : 500)
  const rawReference = String(req.get('x-client-reference') || '')
  const requestId = /^[a-f0-9-]{8,64}$/i.test(rawReference) ? rawReference : ''
  if (multerError && !err.status && multerMessages[err.code]) err.message = multerMessages[err.code]
  // 507（磁盘空间不足）已向上游返回可读信息，不再重复记录为服务器错误。
  if (status >= 500 && status !== 507) {
    if (requestId) console.error(`[request:${requestId}]`, err)
    else console.error(err)
  }
  const upload = req.originalUrl?.match(
    /^\/api\/upload-sessions(?:\/([a-f0-9-]+)(?:\/files\/([a-f0-9-]+))?)?/i,
  )
  if (upload)
    logUpload(err.publicCode || 'UPLOAD_REQUEST_FAILED', {
      status,
      actor: req.user?.id,
      session: upload[1],
      fileId: upload[2],
      requestId,
      method: req.method,
      ...err.uploadProgress,
    })
  if (res.destroyed) return
  if (res.headersSent) return res.end()
  res.status(status).json({
    message:
      status >= 500 && !err.expose
        ? '服务器处理失败，请联系管理员检查日志'
        : err.message || '请求处理失败',
    ...(requestId ? { request_id: requestId } : {}),
    ...(err.publicCode ? { code: err.publicCode } : {}),
  })
}
