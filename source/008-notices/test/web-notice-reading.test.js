import assert from 'node:assert/strict'
import test from 'node:test'
import { onMounted } from 'vue'
import {
  button,
  click,
  input,
  mountView,
  nodes,
  settle,
  textOf,
} from '../../_app/test/web/helpers/view-harness.js'

const detailUrl = '/notices/1'
const readUrl = detailUrl + '/read'
const listUrl = '/courses/1/notices'
const notice = (extra = {}) => ({
  id: 1,
  title: '课程安排',
  status: 'published',
  content_revision: 1,
  content_preview: '通知摘要',
  is_read: false,
  is_updated: false,
  ...extra,
})
const detail = (revision) => ({
  status: 'published',
  content_revision: revision,
  content: '通知正文 ' + revision,
})

async function mountNotices(handler, mode = 'student') {
  let refresh
  const view = await mountView('source/008-notices/web/CourseNotices.vue', {
    props: { courseId: 1, mode },
    handler,
    dependencies: {
      'useRefresh.js': {
        useRefresh(load) {
          refresh = load
          onMounted(load)
        },
      },
    },
  })
  return {
    ...view,
    toggle: () =>
      click(
        nodes(view.root, 'button').find((node) => node.props.class === 'card-head notice-toggle'),
      ),
    refresh: async () => {
      await refresh()
      await settle()
    },
  }
}

test('学生收起通知后，迟到的详情不登记阅读，重新展开后才登记', async () => {
  const pending = Promise.withResolvers()
  let detailCalls = 0
  const view = await mountNotices(({ url }) => {
    if (url === listUrl) return [notice()]
    if (url === detailUrl) return ++detailCalls === 1 ? pending.promise : detail(1)
    if (url === readUrl) return { message: '已记录查看' }
    assert.fail('意外的请求 ' + url)
  })

  const opening = view.toggle()
  await settle()
  assert.equal(detailCalls, 1)
  await view.toggle()
  pending.resolve(detail(1))
  await opening
  assert.equal(view.requests.filter(({ url }) => url === readUrl).length, 0)
  assert.match(textOf(view.root), /未读/)

  await view.toggle()
  assert.deepEqual(
    view.requests.filter(({ url }) => url === readUrl).map(({ body }) => body),
    [{ revision: 1 }],
  )
  assert.equal(nodes(view.root, 'RichTextContent')[0]?.props.content, '通知正文 1')
  assert.doesNotMatch(textOf(view.root), /未读/)
})

test('[core-03] 通知展开期间发现新版本时自动显示，只登记新版', async () => {
  const oldDetail = Promise.withResolvers()
  let current = notice()
  let detailCalls = 0
  const view = await mountNotices(({ url }) => {
    if (url === listUrl) return [current]
    if (url === detailUrl) return ++detailCalls === 1 ? oldDetail.promise : detail(2)
    if (url === readUrl) return { message: '已记录查看' }
    assert.fail('意外的请求 ' + url)
  })

  const opening = view.toggle()
  await settle()
  current = notice({ content_revision: 2, is_read: true, is_updated: true })
  await view.refresh()
  try {
    assert.equal(detailCalls, 2)
    assert.equal(nodes(view.root, 'RichTextContent')[0]?.props.content, '通知正文 2')
  } finally {
    oldDetail.resolve(detail(1))
    await opening
  }
  assert.deepEqual(
    view.requests.filter(({ url }) => url === readUrl).map(({ body }) => body),
    [{ revision: 2 }],
  )
  assert.equal(nodes(view.root, 'RichTextContent')[0]?.props.content, '通知正文 2')
  assert.doesNotMatch(textOf(view.root), /已更新/)
})

test('旧版阅读响应不会清掉更新标记，列表撤回后不再请求正文', async () => {
  const read = Promise.withResolvers()
  const updatedDetail = Promise.withResolvers()
  let current = notice()
  const view = await mountNotices(({ url }) => {
    if (url === listUrl) return [current]
    if (url === detailUrl) return current.content_revision === 1 ? detail(1) : updatedDetail.promise
    if (url === readUrl) return read.promise
    assert.fail('意外的请求 ' + url)
  })

  const opening = view.toggle()
  await settle()
  assert.equal(view.requests.filter(({ url }) => url === readUrl).length, 1)
  current = notice({ content_revision: 2, is_read: true, is_updated: true })
  await view.refresh()
  read.resolve({ message: '已记录查看' })
  await opening
  assert.match(textOf(view.root), /已更新/)

  current = notice({ status: 'withdrawn', title: '已撤回的通知' })
  await view.refresh()
  assert.equal(nodes(view.root, 'RichTextContent').length, 0)
  updatedDetail.resolve(detail(2))
  await settle()
  assert.equal(view.requests.filter(({ url }) => url === detailUrl).length, 2)
  assert.equal(view.requests.filter(({ url }) => url === readUrl).length, 1)
  assert.doesNotMatch(textOf(view.root), /已撤回/)
  assert.match(textOf(view.root), /老师还没有发布通知/)
})

test('学生重新展开同版通知不重拉正文，修订后重新请求', async () => {
  let revision = 1
  const view = await mountNotices(({ url }) => {
    if (url === listUrl) return [notice({ content_revision: revision, is_read: true })]
    if (url === detailUrl) return detail(revision)
    assert.fail('意外的请求 ' + url)
  })

  await view.toggle()
  await view.toggle()
  await view.toggle()
  assert.equal(view.requests.filter(({ url }) => url === detailUrl).length, 1)
  assert.equal(nodes(view.root, 'RichTextContent')[0]?.props.content, '通知正文 1')

  await view.toggle()
  revision = 2
  await view.refresh()
  await view.toggle()
  assert.equal(view.requests.filter(({ url }) => url === detailUrl).length, 2)
  assert.equal(nodes(view.root, 'RichTextContent')[0]?.props.content, '通知正文 2')
})

test('通知标题是可键盘操作的按钮，正文失败可在原处重试', async () => {
  let attempts = 0
  const view = await mountNotices(({ url }) => {
    if (url === listUrl) return [notice()]
    if (url === detailUrl) {
      if (++attempts === 1) throw new Error('网络断开')
      return detail(1)
    }
    if (url === readUrl) return { message: '已记录查看' }
    assert.fail('意外的请求 ' + url)
  })
  const heading = nodes(view.root, 'button').find(
    (node) => node.props.class === 'card-head notice-toggle',
  )
  assert.equal(heading.props['aria-expanded'], false)
  await view.toggle()
  assert.equal(heading.props['aria-expanded'], true)
  assert.match(textOf(view.root), /正文加载失败/)
  assert.equal(view.requests.filter(({ url }) => url === readUrl).length, 0)
  await click(button(view, '重试'))
  assert.equal(attempts, 2)
  assert.equal(nodes(view.root, 'RichTextContent')[0]?.props.content, '通知正文 1')
  assert.doesNotMatch(textOf(view.root), /正文加载失败/)
})

test('学生展开刚撤回的通知时移除整条卡片和正文', async () => {
  let listCalls = 0
  const view = await mountNotices(({ url }) => {
    if (url === listUrl) return ++listCalls === 1 ? [notice()] : []
    if (url === detailUrl)
      throw Object.assign(new Error('通知不可查看'), { response: { status: 404 } })
    assert.fail('意外的请求 ' + url)
  })

  await view.toggle()
  assert.match(textOf(view.root), /老师还没有发布通知/)
  assert.doesNotMatch(textOf(view.root), /课程安排|通知摘要/)
  assert.equal(nodes(view.root, 'RichTextContent').length, 0)
  assert.equal(view.requests.filter(({ url }) => url === readUrl).length, 0)
  assert.deepEqual(view.messages, [])
})

test('教师按钮分别保存草稿、修改原通知和重新发布为新通知', async () => {
  const published = notice({ content: '<p>原正文</p>', content_format: 'html' })
  const withdrawn = notice({
    id: 2,
    title: '撤回稿',
    status: 'withdrawn',
    content: '<p>撤回正文</p>',
    content_format: 'html',
  })
  const view = await mountNotices(({ method, url }) => {
    if (method === 'get' && url === listUrl) return [published, withdrawn]
    if (method === 'post' && url === listUrl) return { id: 3 }
    if (method === 'put' && url === detailUrl) return published
    assert.fail('意外的请求 ' + url)
  }, 'teacher')
  const openCard = (index) =>
    click(nodes(view.root, 'div').filter((node) => node.props.class === 'card-head')[index])
  const actions = () => nodes(nodes(view.root, 'el-dialog')[0], 'el-button').map(textOf)

  await click(button(view, '发布通知'))
  assert.deepEqual(actions(), ['取消', '保存草稿', '立刻发布'])
  await click(button(view, '取消'))
  assert.equal(view.requests.filter(({ method }) => method === 'post').length, 0)
  await click(button(view, '发布通知'))
  await input(nodes(view.root, 'el-input')[0], '新草稿')
  await click(button(view, '保存草稿'))

  await openCard(0)
  await click(button(view, '编辑'))
  assert.deepEqual(actions(), ['取消', '保存修改'])
  await click(button(view, '保存修改'))

  await openCard(1)
  assert.equal(
    nodes(view.root, 'el-button').some((node) => textOf(node) === '历史'),
    false,
  )
  await click(button(view, '重新发布'))
  assert.equal(nodes(view.root, 'el-input')[0].props.modelValue, '撤回稿')
  await click(button(view, '立刻发布'))

  assert.deepEqual(
    view.requests
      .filter(({ method }) => method !== 'get')
      .map(({ method, url, body }) => [method, url, body.status, body.title]),
    [
      ['post', listUrl, 'draft', '新草稿'],
      ['put', detailUrl, 'published', '课程安排'],
      ['post', listUrl, 'published', '撤回稿'],
    ],
  )
})
