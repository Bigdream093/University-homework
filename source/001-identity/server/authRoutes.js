import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { db } from '../../_app/server/src/database/db.js'
import { config } from '../../_app/server/src/config.js'
import { auth } from '../../_shared/server/shared/base/requireAuth.js'
import {
  clientAddress,
  createFailureLimiter,
} from '../../_shared/server/shared/base/attemptLimiter.js'
import { sendRateLimitedResponse } from '../../_shared/server/shared/base/httpResponses.js'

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
const pendingComparisons = new Set()

router.post('/login', async (req, res) => {
  if (typeof req.body.username !== 'string' || typeof req.body.password !== 'string')
    return res.status(400).json({ message: '请填写账号和密码' })
  const username = String(req.body.username || '').trim()
  const address = clientAddress(req)
  const addressGate = addressAttempts.check(address)
  if (!addressGate.allowed)
    return sendRateLimitedResponse(res, addressGate.retryAfter, {
      accountRetryAfter: 0,
      addressRetryAfter: addressGate.retryAfter,
    })
  let user = db.prepare('SELECT * FROM users WHERE username=?').get(username)
  const identityKey = user ? `${address}:user:${user.id}` : `${address}:unknown:${username}`
  const identityGate = identityAttempts.check(identityKey)
  if (!identityGate.allowed)
    return sendRateLimitedResponse(res, identityGate.retryAfter, {
      accountRetryAfter: identityGate.retryAfter,
      addressRetryAfter: 0,
    })
  let passwordMatches = false
  const isProductionTeacherDefault =
    process.env.NODE_ENV === 'production' && user?.role === 'teacher' && req.body.password === '123456'
  if (user?.status === 'active' && !isProductionTeacherDefault) {
    if (pendingComparisons.has(identityKey))
      return sendRateLimitedResponse(res, 1, { accountRetryAfter: 1, addressRetryAfter: 0 })
    pendingComparisons.add(identityKey)
    try {
      passwordMatches = await bcrypt.compare(req.body.password, user.password_hash)
    } finally {
      pendingComparisons.delete(identityKey)
    }
    if (passwordMatches) {
      user = db.prepare("SELECT * FROM users WHERE id=? AND status='active' AND auth_version=? AND password_hash=?")
        .get(user.id, user.auth_version, user.password_hash)
      const latestAddressGate = addressAttempts.check(address)
      if (!latestAddressGate.allowed)
        return sendRateLimitedResponse(res, latestAddressGate.retryAfter, {
          accountRetryAfter: 0,
          addressRetryAfter: latestAddressGate.retryAfter,
        })
    }
  }
  if (!passwordMatches || !user) {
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
      { id: user.id, role: user.role, auth_version: user.auth_version || 0, credential_policy: 1 },
      config.jwtSecret,
      { expiresIn: '24h' },
    ),
    user: profile,
  })
})

router.get('/session', auth, (req, res) => {
  res.json({ id: req.user.id, role: req.user.role })
})

router.put('/password', auth, async (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)
  const { oldPassword, newPassword: password } = req.body
  if (typeof oldPassword !== 'string' || !(await bcrypt.compare(oldPassword, user.password_hash)))
    return res.status(400).json({ message: '原密码不正确' })
  if (
    typeof password !== 'string' ||
    password.length < (process.env.NODE_ENV === 'production' ? 8 : 6)
  )
    return res
      .status(400)
      .json({ message: process.env.NODE_ENV === 'production' ? '新密码至少8位' : '新密码至少6位' })
  if (bcrypt.truncates(password)) return res.status(400).json({ message: '新密码最多72字节' })
  if (await bcrypt.compare(password, user.password_hash))
    return res.status(400).json({ message: '新密码不能与原密码相同' })
  const passwordHash = await bcrypt.hash(password, 10)
  const result = db
    .prepare(
      "UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=? AND status='active' AND auth_version=?",
    )
    .run(passwordHash, user.id, user.auth_version)
  if (!result.changes) return res.status(409).json({ message: '账号状态已变化，请重新登录' })
  res.json({ message: '密码已修改，请重新登录' })
})

export default router
