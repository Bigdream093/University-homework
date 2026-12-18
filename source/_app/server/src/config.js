import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const here = path.dirname(fileURLToPath(import.meta.url))
const serverRoot = path.resolve(here, '..')
const previousRoot = path.resolve(serverRoot, '../../server')
const workingDirectory = process.cwd()
const localEnv = path.join(workingDirectory, '.env')
const legacyEnv = path.join(previousRoot, '.env')
const envPath = workingDirectory === serverRoot && !fs.existsSync(localEnv) ? legacyEnv : localEnv
dotenv.config({ path: envPath, quiet: true })
if (process.env.NODE_ENV === 'production' && process.env.TZ !== 'Asia/Shanghai')
  throw new Error('生产环境必须设置 TZ=Asia/Shanghai')
const jwtSecret = process.env.JWT_SECRET
if (
  process.env.NODE_ENV === 'production' &&
  (!jwtSecret ||
    Buffer.byteLength(jwtSecret, 'utf8') < 32 ||
    jwtSecret === 'replace-with-a-long-random-string')
)
  throw new Error('生产环境必须设置至少32字节的非示例 JWT_SECRET')
const uploadMaxMb = Number(process.env.UPLOAD_MAX_MB || 1024)
const materialUploadMaxMb = Number(process.env.MATERIAL_UPLOAD_MAX_MB || 10240)
const uploadRequestTimeoutMs = Number(process.env.UPLOAD_REQUEST_TIMEOUT_MS || 2 * 60 * 60 * 1000)
const uploadChunkIdleMs = Number(process.env.UPLOAD_CHUNK_IDLE_MS || 60_000)
if (!Number.isSafeInteger(uploadChunkIdleMs) || uploadChunkIdleMs < 1000 || uploadChunkIdleMs > 2_147_483_647)
  throw new Error('UPLOAD_CHUNK_IDLE_MS 必须在 1000 到 2147483647 毫秒之间')
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0)
if (!Number.isFinite(uploadMaxMb) || uploadMaxMb <= 0) throw new Error('UPLOAD_MAX_MB 必须是正数')
if (!Number.isFinite(materialUploadMaxMb) || materialUploadMaxMb <= 0)
  throw new Error('MATERIAL_UPLOAD_MAX_MB 必须是正数')
if (!Number.isSafeInteger(uploadRequestTimeoutMs) || uploadRequestTimeoutMs < 5 * 60 * 1000)
  throw new Error('UPLOAD_REQUEST_TIMEOUT_MS 必须是至少300000毫秒的整数')
if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 10)
  throw new Error('TRUST_PROXY_HOPS 必须是0到10之间的整数')

const corsSetting = process.env.CORS_ORIGINS?.trim()
const corsOrigins = (corsSetting || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
  .map((origin) => {
    const url = URL.parse(origin)
    if (
      !url ||
      url.protocol !== 'http:' ||
      url.hostname.includes('*') ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      throw new Error('CORS_ORIGINS 只允许明确的 HTTP 来源，可包含端口')
    return url.origin
  })
if (corsSetting && !corsOrigins.length) throw new Error('CORS_ORIGINS 已设置但没有解析出有效来源')

function resolveStorageDir(value, name) {
  if (value && path.isAbsolute(value)) return value
  const legacy = path.resolve(previousRoot, value || name)
  const current = path.resolve(serverRoot, value || name)
  return fs.existsSync(current) || !fs.existsSync(legacy) ? current : legacy
}

export const config = {
  port: Number(process.env.PORT || 12345),
  jwtSecret: jwtSecret || 'dev-only-change-this-secret',
  corsOrigins,
  uploadMaxMb,
  materialUploadMaxMb,
  materialUploadMaxBytes: materialUploadMaxMb * 1024 ** 2,
  uploadRequestTimeoutMs,
  uploadChunkIdleMs,
  trustProxyHops,
  dataDir: resolveStorageDir(process.env.DATA_DIR, 'data'),
  uploadDir: resolveStorageDir(process.env.UPLOAD_DIR, 'uploads'),
  webDist: path.resolve(serverRoot, '../web/dist'),
}
