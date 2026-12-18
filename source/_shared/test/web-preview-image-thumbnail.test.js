import assert from 'node:assert/strict'
import test from 'node:test'
import { click, mountView, nodes, settle } from '../../_app/test/web/helpers/view-harness.js'

test('预览图依次解码，列表使用缩略图而上传保留原文件', async (t) => {
  const sortable = { create: () => ({ option() {}, destroy() {} }) }
  const view = await mountView('source/_shared/web/shared/files/upload/PreviewImagePicker.vue', {
    dependencies: { sortablejs: { default: sortable } },
  })
  const bitmaps = []
  const drawSizes = []
  const closed = []
  const pending = []
  const revoked = []
  t.mock.method(URL, 'revokeObjectURL', (url) => revoked.push(url))
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value(file) {
      bitmaps.push(file)
      const job = Promise.withResolvers()
      pending.push(() => job.resolve({ width: 8000, height: 6000, close: () => closed.push(file) }))
      return job.promise
    },
  })
  t.after(() => delete globalThis.createImageBitmap)
  document.createElement = (tag) => {
    assert.equal(tag, 'canvas')
    return {
      getContext: () => ({
        drawImage(_bitmap, _x, _y, width, height) {
          drawSizes.push([width, height])
        },
      }),
      toBlob(callback) {
        callback(new Blob(['small'], { type: 'image/webp' }))
      },
    }
  }
  const files = [
    new File(['first original'], 'board-a.png', { type: 'image/png' }),
    new File(['second original'], 'board-b.png', { type: 'image/png' }),
  ]
  nodes(view.root, 'input')[0].props.onChange({ target: { files, value: '' } })
  await settle()
  assert.deepEqual(bitmaps, [files[0]])
  assert.equal(nodes(view.root, 'img').length, 0)
  pending.shift()()
  await settle()
  assert.deepEqual(bitmaps, files)
  assert.deepEqual(drawSizes, [[360, 270]])
  assert.equal(nodes(view.root, 'img').length, 1)
  const thumb = nodes(view.root, 'img')[0].props.src
  await click(
    nodes(view.root, 'button').find((el) => el.props.class.includes('preview-thumb__image')),
  )
  assert.deepEqual(
    nodes(view.root, 'ImagePreviewDialog')[0].props.previews.map(({ file }) => file),
    files,
  )
  await click(nodes(view.root, 'button').find((el) => el.props.class.includes('preview-remove')))
  assert.deepEqual(revoked, [thumb])
  pending.shift()()
  await settle()
  assert.deepEqual(closed, files)
  assert.deepEqual(drawSizes, [
    [360, 270],
    [360, 270],
  ])
  assert.equal(nodes(view.root, 'img').length, 1)
})
