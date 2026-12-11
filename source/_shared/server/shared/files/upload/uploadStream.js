import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { httpError } from '../../base/httpError.js'

export async function writeUploadStream(input, destination, { maxBytes, onLimit } = {}) {
  const hash = createHash('sha256')
  let bytes = 0
  const output = fs.createWriteStream(destination)
  const fingerprint = new Transform({
    transform(chunk, _encoding, done) {
      bytes += chunk.length
      hash.update(chunk)
      if (maxBytes && bytes > maxBytes)
        return done(onLimit?.() ?? httpError(413, '上传文件超过大小限制'))
      done(null, chunk)
    },
  })
  try {
    await pipeline(input, fingerprint, output)
  } catch (error) {
    await fs.promises.rm(destination, { force: true }).catch(() => {})
    throw error
  }
  return { size: output.bytesWritten, sha256: hash.digest('hex') }
}
