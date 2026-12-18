import assert from 'node:assert/strict'
import test from 'node:test'
import {
  button,
  click,
  mountView,
  nodes,
  textOf,
} from '../../_app/test/web/helpers/view-harness.js'

test('作业卡片：待批改只显示份数，不显示总人数', async () => {
  const view = await mountView('source/004-assignments/web/CourseAssignmentsPanel.vue', {
    props: {
      assignments: [
        {
          id: 1,
          title: '第一次作业',
          status: 'published',
          unsubmitted_count: 2,
          expected_count: 28,
          pending_review_count: 3,
        },
        {
          id: 2,
          title: '第二次作业',
          status: 'published',
          unsubmitted_count: 1,
          expected_count: 28,
          pending_review_count: 5,
        },
      ],
      course: { id: 1, status: 'active' },
    },
  })
  const content = textOf(view.root)
  assert.match(content, /待批改 3 份/)
  assert.match(content, /待批改 5 份/)
  assert.doesNotMatch(content, /\/(?:28)\s*待批改/)
})

test('学生卡片显示摘要和有效截止，并发出选中的作业 ID', async () => {
  const opened = []
  const view = await mountView('source/004-assignments/web/CourseAssignmentsPanel.vue', {
    props: {
      mode: 'student',
      course: { id: 1, status: 'active' },
      assignments: [
        {
          id: 42,
          title: '场地分析',
          status: 'published',
          assignment_summary: '标注主要交通流线',
          can_submit: true,
          deadline: '2026-12-02 18:00:00',
          effective_deadline: '2026-12-04 18:00:00',
          total_score: 100,
        },
      ],
      onOpenAssignment: (id) => opened.push(id),
    },
  })

  assert.match(textOf(view.root), /截止：2026-12-04 18:00:00/)
  assert.doesNotMatch(textOf(view.root), /2026-12-02 18:00:00/)
  const cardHeader = nodes(view.root, 'div').find((node) => node.props.class === 'card-head')
  await click(cardHeader)
  assert.match(textOf(view.root), /作业摘要\s*标注主要交通流线/)
  await click(button(view, '去提交 →'))
  assert.deepEqual(opened, [42])
})
