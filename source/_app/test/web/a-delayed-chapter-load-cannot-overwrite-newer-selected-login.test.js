import {
  assert,
  helpDependencies,
  loadHelpChapters,
  mountView,
  nodes,
  reactive,
  settle,
  test,
  waitFor,
} from './_support/help-manual.js'

test('a delayed chapter load cannot overwrite a newer selected login role', async () => {
  const route = reactive({ query: { scope: 'login' }, hash: '' })
  let resolveStudent
  const loader = ({ role, ...options }) =>
    role === 'student'
      ? new Promise((resolve) => {
          resolveStudent = resolve
        })
      : loadHelpChapters({ role, ...options })
  const view = await mountView('docs/help/HelpView.vue', {
    route,
    dependencies: helpDependencies(route, null, loader),
  })
  try {
    assert.equal(typeof resolveStudent, 'function')
    route.query.role = 'teacher'
    await waitFor(() => nodes(view.root, 'article')[0]?.props.id === 'chapter-teacher-login')
    resolveStudent(await loadHelpChapters({ role: 'student', login: true }))
    await settle()
    assert.equal(nodes(view.root, 'article')[0].props.id, 'chapter-teacher-login')
    assert.equal(view.requests.length, 0)
  } finally {
    view.dispose()
  }
})
