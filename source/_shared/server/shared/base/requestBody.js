import { httpError } from './httpError.js'

export function allowMultipartBody(req, _res, next) {
  if (req.body === undefined && !req.is('multipart/form-data'))
    throw httpError(415, '此接口需要 application/json 或 multipart/form-data 请求体')
  next()
}
