import {
  assert,
  button,
  click,
  input,
  nodes,
  serializeRequiredQuestions,
  student,
  test,
  textOf,
} from '../../_shared/test/_support/business-interactions.js'
import { checkFile } from '../web/submitRules.js'
import {
  allowedUploadName,
  fileExtension as serverFileExtension,
} from '../../_shared/server/shared/files/fileRules.js'

test('提交页：文件后缀、大小与必需预览图控制提交按钮', async () => {
  const view = await student({
    a: {
      type: 'document',
      required_answer: null,
      max_file_mb: 10,
      allowed_extensions: 'dwg',
      require_preview_image: 1,
      preview_max_count: 2,
    },
  })
  assert.equal(button(view, '确认提交').props.disabled, true)
  await input(nodes(view.root, 'FileDropZone')[0], new File(['bad'], 'bad.exe'))
  assert.match(view.messages.at(-1).text, /后缀/)
  assert.equal(nodes(view.root, 'FileDropZone')[0].props.modelValue, null)
  await input(nodes(view.root, 'FileDropZone')[0], {
    name: 'large.dwg',
    size: 10 * 1024 * 1024 + 1,
  })
  assert.match(view.messages.at(-1).text, /不超过 10 MB/)
  const source = new File(['drawing'], 'design.dwg'),
    preview = new File(['png'], 'preview.png')
  await input(nodes(view.root, 'FileDropZone')[0], source)
  assert.equal(button(view, '确认提交').props.disabled, true)
  await input(nodes(view.root, 'PreviewImagePicker')[0], [preview])
  await click(button(view, '确认提交'))
  assert.deepEqual(
    view.calls[0].files.map((x) => [x.role, x.order, x.file.name]),
    [
      ['source', 0, 'design.dwg'],
      ['preview', 1, 'preview.png'],
    ],
  )
  assert.deepEqual(view.calls[0].fallback.fields, {
    content: '',
    answer_question: '',
    submission_mode: 'overwrite',
    base_version: 0,
  })
  assert.equal(view.calls[0].fallback.file.name, 'design.dwg')
  assert.equal(view.calls[0].fallback.extraFiles[0].name, 'preview.png')
})

test('提交页：题目规范显示在答案框占位提示中，全部题目填写后才能提交', async () => {
  const questions = serializeRequiredQuestions([
    {
      id: 'time',
      title: '你完成作业用了多少时间？',
      guidance: '以小时为单位，保留一位小数。',
      maxChars: 20,
    },
    { id: 'reflection', title: '你遇到的主要困难是什么？', guidance: '写明问题和解决方法。' },
  ])
  const view = await student({ a: { required_answer: questions } })
  const fields = nodes(view.root, 'el-input')
  assert.match(textOf(view.root), /必答题目 1/)
  assert.match(textOf(view.root), /必答题目 2/)
  assert.doesNotMatch(textOf(view.root), /必填|答题规范（老师设置）/)
  assert.equal(fields.length, 2)
  assert.equal(fields[0].props.placeholder, '以小时为单位，保留一位小数。')
  assert.equal(fields[0].props.maxlength, 20)
  assert.equal(fields[1].props.placeholder, '写明问题和解决方法。')
  assert.equal(fields[1].props.maxlength, 5000)
  assert.equal(button(view, '确认提交').props.disabled, true)
  await input(nodes(view.root, 'FileDropZone')[0], new File(['ok'], 'work.txt'))
  await input(fields[0], '2.5小时')
  assert.equal(button(view, '确认提交').props.disabled, true)
  await input(fields[1], '困难：配色。解决：比较三种方案。')
  await click(button(view, '确认提交'))
  assert.equal(view.calls[0].metadata.answer_question, questions)
  assert.deepEqual(Object.values(JSON.parse(view.calls[0].metadata.content).answers), [
    '2.5小时',
    '困难：配色。解决：比较三种方案。',
  ])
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
