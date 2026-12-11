import {
  assert,
  helpDependencies,
  mountView,
  nodes,
  reactive,
  settle,
  test,
  textOf,
  waitFor,
} from './_support/help-manual.js'

test('authenticated help selects only current chapters and updates the URL', async () => {
  const route = reactive({ query: {}, hash: '#student-extension' })
  const view = await mountView('docs/help/HelpView.vue', {
    route,
    dependencies: helpDependencies(route, { role: 'student' }),
  })
  await waitFor(() => nodes(view.root, 'article').length === 1)
  assert.equal(nodes(view.root, 'article')[0].props.id, 'chapter-student-account')
  assert.equal(nodes(view.root, 'a').length, 6)
  route.hash = '#chapter-student-group'
  await waitFor(() => nodes(view.root, 'article')[0]?.props.id === 'chapter-student-group')
  route.hash = '#chapter-teacher-grading'
  await waitFor(() => nodes(view.root, 'article')[0]?.props.id === 'chapter-student-account')
  const notice = nodes(view.root, 'a').find((node) => textOf(node) === '通知')
  await notice.props.onClick({ preventDefault() {} })
  await settle()
  assert.equal(route.hash, '#chapter-student-notice')
  assert.equal(nodes(view.root, 'article')[0].props.id, 'chapter-student-notice')
  assert.equal(view.requests.length, 0)
})
