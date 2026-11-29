import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeExtensions } from '../../../server/src/shared/files/fileRules.js'
import { checkFile } from '../../../web/src/modules/submissions/submitRules.js'
import {
  allowedUploadName,
  fileExtension as serverFileExtension,
  parseAllowedExtensions,
} from '../../../server/src/shared/files/fileRules.js'

test('后缀名按唯一类型计数：重复输入不占用20种类型限额', () => {
  const input = Array(21).fill('.PDF').join('，') + '; Zip'
  assert.deepEqual(normalizeExtensions(input), { list: ['pdf', 'zip'] })
  assert.deepEqual(parseAllowedExtensions(input), ['pdf', 'zip'])
  assert.ok(normalizeExtensions(Array.from({ length: 21 }, (_, i) => `ext${i}`).join(',')).error)
  assert.throws(
    () => parseAllowedExtensions(Array.from({ length: 21 }, (_, i) => `ext${i}`).join(','), false),
    /超过 20 个/,
  )
  assert.ok(normalizeExtensions('pdf,exe/path').error)
  assert.throws(() => parseAllowedExtensions('pdf,exe/path'), /格式无效/)
  assert.throws(() => parseAllowedExtensions('exe'), /系统支持/)
})

test('前后端一致拒绝仅有点开头后缀的 .jpg 文件名', () => {
  assert.equal(serverFileExtension('.jpg'), '')
  assert.equal(allowedUploadName('.jpg'), false)
  assert.deepEqual(checkFile({ name: '.jpg', size: 1024 }, ['jpg'], 20), {
    extension: '',
    extensionValid: false,
    sizeValid: true,
  })
  assert.equal(allowedUploadName('answer.JPG'), true)
})
