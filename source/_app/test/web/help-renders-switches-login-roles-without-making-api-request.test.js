import {
  assert,
  helpDependencies,
  mountView,
  nodes,
  reactive,
  test,
  textOf,
  waitFor,
} from './_support/help-manual.js'

test('help renders and switches login roles without making an API request', async () => {
  const route = reactive({ query: { scope: 'login' }, hash: '' })
  const view = await mountView('docs/help/HelpView.vue', {
    route,
    handler: () => {
      throw new Error('Help must not request the backend')
    },
    dependencies: helpDependencies(route, { role: 'teacher' }),
  })
  await waitFor(() => nodes(view.root, 'article').length === 1)
  assert.equal(nodes(view.root, 'article')[0].props.id, 'chapter-student-login')
  assert.equal(nodes(view.root, 'nav').length, 0)
  assert.match(textOf(view.root), /忘记密码/)
  route.query.role = 'teacher'
  await waitFor(() => nodes(view.root, 'article')[0]?.props.id === 'chapter-teacher-login')
  assert.match(textOf(view.root), /用工号和密码登录/)
  assert.equal(view.requests.length, 0)
})
