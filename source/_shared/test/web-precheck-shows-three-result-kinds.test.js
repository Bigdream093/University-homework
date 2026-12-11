import {
  assert,
  button,
  input,
  nodes,
  serializeRequiredQuestions,
  student,
  test,
  textOf,
} from './_support/business-interactions.js'

test('提交检查：只展示逐题填写、源文件和预览图三类结果，通过时使用简短文案', async () => {
  const view = await student({
    a: {
      type: 'document',
      required_answer: serializeRequiredQuestions([
        { id: 'time', title: '完成用时？', guidance: '' },
      ]),
      max_file_mb: 10,
      allowed_extensions: 'dwg',
      require_preview_image: 1,
      preview_max_count: 1,
    },
  })
  const checks = () => {
    const section = nodes(view.root, 'section').find((n) => n.props['aria-label'] === '提交检查')
    return nodes(section, 'li').map((n) => textOf(n).trim())
  }
  assert.deepEqual(checks(), [
    '× 尚未回答第1道必答题目',
    '× 尚未选择源文件',
    '× 尚未选择预览图（最多 1 张）',
  ])
  await input(nodes(view.root, 'el-input')[0], '2小时')
  await input(nodes(view.root, 'FileDropZone')[0], new File(['drawing'], 'design.dwg'))
  await input(nodes(view.root, 'PreviewImagePicker')[0], [new File(['png'], 'preview.png')])
  assert.deepEqual(checks(), [
    '✓ 第1道必答题目已填写',
    '✓ 源文件已上传并符合要求',
    '✓ 预览图上传并符合要求',
  ])
  assert.equal(button(view, '确认提交').props.disabled, false)
  await input(nodes(view.root, 'PreviewImagePicker')[0], [
    new File(['png'], 'one.png'),
    new File(['png'], 'two.png'),
  ])
  assert.equal(checks()[2], '× 预览图超过最多 1 张')
  assert.equal(button(view, '确认提交').props.disabled, true)
})
