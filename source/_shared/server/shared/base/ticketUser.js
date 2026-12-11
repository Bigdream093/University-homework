import { db } from '../../../../_app/server/src/database/db.js'
import { httpError } from './httpError.js'

export function ticketUser(userId, authVersion, message = '凭证已失效，请重新登录') {
  const user = db
    .prepare('SELECT id,username,name,role,status,auth_version FROM users WHERE id=?')
    .get(userId)
  if (!user || user.status !== 'active') throw httpError(401, '账号不存在或已停用')
  if (Number(authVersion) !== Number(user.auth_version || 0)) throw httpError(401, message)
  return user
}
