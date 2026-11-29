import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { db } from '../../database/db.js'
import { config } from '../../config.js'
import { auth } from '../../shared/base/requireAuth.js'
import { clientAddress, createFailureLimiter } from '../../shared/base/attemptLimiter.js'
import { sendRateLimitedResponse } from '../../shared/base/httpResponses.js'

const router = Router()
const identityAttempts = createFailureLimiter({
  maxFailures: 5,
  failureDelaysMs: [0, 1000, 2000, 4000],
  lockMs: 2 * 60 * 1000,
})
const addressAttempts = createFailureLimiter({
  maxFailures: 20,
  baseDelayMs: 0,
  lockMs: 15 * 60 * 1000,
})

router.post('/login', (req, res) => {
  const username = String(req.body.username || '').trim()
  const address = clientAddress(req),
    identityKey = `${address}:${username.toLowerCase()}`
  const identityGate = identityAttempts.check(identityKey),
    addressGate = addressAttempts.check(address)
  if (!identityGate.allowed || !addressGate.allowed) {
    const retryAfter = Math.max(identityGate.retryAfter, addressGate.retryAfter)
    return sendRateLimitedResponse(res, retryAfter, {
      accountRetryAfter: identityGate.retryAfter,
      addressRetryAfter: addressGate.retryAfter,
    })
  }
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(username)
  if (
    !user ||
    user.status !== 'active' ||
    !bcrypt.compareSync(String(req.body.password || ''), user.password_hash)
  ) {
    const accountRetryAfter = identityAttempts.fail(identityKey)
    const addressRetryAfter = addressAttempts.fail(address)
    const retryAfter = Math.max(accountRetryAfter, addressRetryAfter)
    if (retryAfter > 0) res.set('Retry-After', String(retryAfter))
    return res.status(401).json({ message: '账号或密码错误', accountRetryAfter, addressRetryAfter })
  }
  identityAttempts.success(identityKey)
  addressAttempts.success(address)
  const profile = {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
  }
  res.json({
    token: jwt.sign(
      { id: user.id, role: user.role, auth_version: user.auth_version || 0 },
      config.jwtSecret,
      { expiresIn: '24h' },
    ),
    user: profile,
  })
})

router.put('/password', auth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)
  if (!bcrypt.compareSync(String(req.body.oldPassword || ''), user.password_hash))
    return res.status(400).json({ message: '原密码不正确' })
  const password = String(req.body.newPassword || '')
  if (password.length < 6) return res.status(400).json({ message: '新密码至少6位' })
  db.prepare(
    'UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=?',
  ).run(bcrypt.hashSync(password, 10), user.id)
  res.json({ message: '密码已修改，请重新登录' })
})

export default router
