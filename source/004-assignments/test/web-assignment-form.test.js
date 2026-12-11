import assert from 'node:assert/strict'
import test from 'node:test'
import {
  button,
  click,
  input,
  mountView,
  nodes,
  settle,
  textOf,
} from '../../_app/test/web/helpers/view-harness.js'
import { createRequiredQuestionId } from '../web/requiredQuestionId.js'

test('作业表单：新建时传递后缀设置，重新打开时清空表单', async () => {
  const view = await mountView('source/_shared/web/pages/TchCourseview.vue', {
    dependencies: { 'useDraggableTabs.js': { useDraggableTabs: () => {} } },
    handler: async (config, body) => {
      if (config.method === 'post' && config.url === '/courses/1/assignments')
        return { id: 2, ...body }
      if (config.url === '/courses/1') return { id: 1, name: '设计课', status: 'active' }
      if (config.url.endsWith('/students') || config.url.endsWith('/assignments')) return []
      throw Error('Unexpected request ' + config.url)
    },
  })
  assert.match(textOf(view.root), /暂无待截止作业/)
  await click(button(view, '发布新作业'))
  const fields = nodes(view.root, 'el-input')
  await input(fields[0], '新作业')
  await click(button(view, '保存'))
  assert.equal(
    view.requests.some((request) => request.method === 'post'),
    false,
  )
  assert.match(view.messages.at(-1).text, /请填写作业摘要/)
  await input(
    nodes(view.root, 'el-input').find((field) => field.props.type === 'textarea'),
    '  作业的独立摘要  ',
  )
  await input(
    fields.find((field) => field.props.placeholder === '如：dwg, zip, psd'),
    '.ZIP；dwg',
  )
  await click(button(view, '保存'))
  const created = view.requests.find((r) => r.method === 'post')
  assert.equal(created.body.title, '新作业')
  assert.equal(created.body.assignment_summary, '作业的独立摘要')
  assert.equal(created.body.allowed_extensions, '.ZIP；dwg')
  assert.equal(created.body.description_format, 'html')
  await click(button(view, '发布新作业'))
  assert.equal(nodes(view.root, 'el-input')[0].props.modelValue, '')
})

test('作业表单：保存请求处理中连续触发只发送一次', async () => {
  let finishSave
  const view = await mountView('source/_shared/web/pages/TchCourseview.vue', {
    dependencies: { 'useDraggableTabs.js': { useDraggableTabs: () => {} } },
    handler: async (config) => {
      if (config.method === 'post' && config.url === '/courses/1/assignments')
        return new Promise((resolve) => {
          finishSave = resolve
        })
      if (config.url === '/courses/1') return { id: 1, name: '设计课', status: 'active' }
      if (config.url.endsWith('/students') || config.url.endsWith('/assignments')) return []
      throw Error('Unexpected request ' + config.url)
    },
  })
  await click(button(view, '发布新作业'))
  await input(nodes(view.root, 'el-input')[0], '重复点击保护')
  await input(
    nodes(view.root, 'el-input').find((field) => field.props.type === 'textarea'),
    '重复点击测试摘要',
  )
  const save = button(view, '保存').props.onClick
  const first = save()
  await settle()
  const repeated = save()
  await settle()
  assert.equal(
    view.requests.filter(
      (request) => request.method === 'post' && request.url === '/courses/1/assignments',
    ).length,
    1,
  )
  assert.equal(button(view, '保存').props.loading, true)
  finishSave({ id: 2 })
  await Promise.all([first, repeated])
})

test('课程页：可添加多道必答题目，弹窗确定后锁定，取消修改保留原内容', async () => {
  const view = await mountView('source/_shared/web/pages/TchCourseview.vue', {
    dependencies: { 'useDraggableTabs.js': { useDraggableTabs: () => {} } },
    handler: async (config, body) => {
      if (config.method === 'post' && config.url === '/courses/1/assignments')
        return { id: 2, ...body }
      if (config.url === '/courses/1') return { id: 1, name: '设计课', status: 'active' }
      if (config.url.endsWith('/students') || config.url.endsWith('/assignments')) return []
      throw Error('Unexpected request ' + config.url)
    },
  })
  await click(button(view, '发布新作业'))
  await input(nodes(view.root, 'el-input')[0], '多题作业')
  await input(
    nodes(view.root, 'el-input').find((field) => field.props.type === 'textarea'),
    '依次完成必答题',
  )
  for (const [title, guidance] of [
    ['总用时？', '用小时填写。'],
    ['主要困难？', '说明解决方式。'],
  ]) {
    await click(button(view, '＋ 新增必答题目'))
    const maxCharsField = nodes(view.root, 'el-input-number').find(
      (field) => field.props['aria-label'] === '每题最多字符数',
    )
    assert.equal(maxCharsField.props.modelValue, 5000)
    if (title === '总用时？') await input(maxCharsField, 1200)
    await input(
      nodes(view.root, 'el-input').find((field) => field.props['aria-label'] === '必答题目'),
      title,
    )
    await click(button(view, '确定'))
    assert.match(view.messages.at(-1).text, /填写答题规范/)
    await input(
      nodes(view.root, 'el-input').find((field) => field.props['aria-label'] === '答题规范'),
      guidance,
    )
    await click(button(view, '确定'))
    assert.equal(
      nodes(view.root, 'el-input').filter((field) => field.props['aria-label'] === '必答题目')
        .length,
      0,
    )
  }
  assert.equal(nodes(view.root, 'el-tag').filter((tag) => textOf(tag).includes('已锁定')).length, 2)
  await click(nodes(view.root, 'el-button').find((node) => textOf(node) === '解锁修改'))
  await input(
    nodes(view.root, 'el-input').find((field) => field.props['aria-label'] === '必答题目'),
    '取消的修改',
  )
  await click(button(view, '取消编辑'))
  await click(button(view, '保存'))
  const created = view.requests.find(
    (request) => request.method === 'post' && request.url === '/courses/1/assignments',
  )
  const questions = created.body.required_questions
  assert.deepEqual(
    questions.map((question) => [question.title, question.guidance, question.maxChars]),
    [
      ['总用时？', '用小时填写。', 1200],
      ['主要困难？', '说明解决方式。', 5000],
    ],
  )
  assert.notEqual(questions[0].id, questions[1].id)
})

test('必答题编号：HTTP 环境仅提供 getRandomValues 时仍可生成不重复的 UUID', () => {
  let seed = 0
  const insecureContextCrypto = {
    getRandomValues(bytes) {
      for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = seed++ & 0xff
      }
      return bytes
    },
  }

  const first = createRequiredQuestionId(insecureContextCrypto)
  const second = createRequiredQuestionId(insecureContextCrypto)

  assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.notEqual(first, second)
})
