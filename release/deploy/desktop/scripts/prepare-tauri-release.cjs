const fs = require('node:fs')
const path = require('node:path')
const { createHash, createPublicKey, verify } = require('node:crypto')
const { config, installerName, browserName, updateBase } = require('./desktop-release-config.cjs')
const { browserEntry } = require('./prepare-browser-release.cjs')
const { createManifest } = require('../../release-manifest.cjs')

function verifyUpdaterSignature(installer, signatureFile, version = config.version) {
  const publicLines = Buffer.from(config.plugins.updater.pubkey, 'base64')
    .toString('utf8')
    .trim()
    .split(/\r?\n/)
  const publicBytes = Buffer.from(publicLines[1], 'base64')
  const signatureLines = Buffer.from(fs.readFileSync(signatureFile, 'utf8').trim(), 'base64')
    .toString('utf8')
    .trim()
    .split(/\r?\n/)
  const signatureBytes = Buffer.from(signatureLines[1], 'base64')
  if (
    publicBytes.length !== 42 ||
    signatureBytes.length !== 74 ||
    !publicBytes.subarray(2, 10).equals(signatureBytes.subarray(2, 10))
  )
    throw new Error('Tauri 更新签名与配置公钥不匹配')
  const key = createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), publicBytes.subarray(10)]),
    format: 'der',
    type: 'spki',
  })
  const contents = fs.readFileSync(installer)
  const algorithm = signatureBytes.subarray(0, 2).toString('ascii')
  if (!['ED', 'Ed'].includes(algorithm)) throw new Error('不支持的 Tauri 更新签名算法')
  const message = algorithm === 'ED' ? createHash('blake2b512').update(contents).digest() : contents
  const signature = signatureBytes.subarray(10)
  const trustedComment = signatureLines[2]?.replace(/^trusted comment: /, '')
  if (
    !trustedComment?.split('\t').some((field) => field.trimStart() === `version:${version}`) ||
    !verify(null, message, key, signature) ||
    !verify(
      null,
      Buffer.concat([signature, Buffer.from(trustedComment)]),
      key,
      Buffer.from(signatureLines[3], 'base64'),
    )
  )
    throw new Error('Tauri 安装包、更新签名或签名版本校验失败')
}


function prepareRelease(installer, destination, updateUrl = updateBase()) {
  const base = updateBase(updateUrl)
  const signature = installer + '.sig'
  if (!fs.statSync(installer).size || !fs.statSync(signature).size)
    throw new Error('安装包或签名为空')
  verifyUpdaterSignature(installer, signature)
  fs.mkdirSync(path.dirname(destination), { recursive: true })
  const stage = fs.mkdtempSync(path.join(path.dirname(destination), '.course-assistant-release-'))
  try {
    const updates = path.join(stage, 'update/course-assistant/win-x64')
    fs.mkdirSync(updates, { recursive: true })
    fs.copyFileSync(installer, path.join(updates, installerName))
    fs.copyFileSync(signature, path.join(updates, installerName + '.sig'))
    const latest = {
      version: config.version,
      platforms: {
        'windows-x86_64': {
          url: new URL(encodeURIComponent(installerName), base).href,
          signature: fs.readFileSync(signature, 'utf8').trim(),
        },
      },
    }
    fs.writeFileSync(path.join(updates, 'latest.json'), JSON.stringify(latest, null, 2) + '\n')
    fs.writeFileSync(path.join(stage, browserName), browserEntry())
    createManifest(stage, ['desktop-win', 'browser'])
    if (fs.existsSync(destination)) throw new Error('请选择尚不存在的交付目录')
    fs.renameSync(stage, destination)
  } finally {
    fs.rmSync(stage, { recursive: true, force: true })
  }
}

if (require.main === module) {
  const [installer, destination] = process.argv.slice(2)
  if (!installer || !destination)
    throw new Error('用法：npm run prepare:release -- <已签名安装程序> <新交付目录>')
  prepareRelease(path.resolve(installer), path.resolve(destination))
}

module.exports = { prepareRelease, verifyUpdaterSignature }
