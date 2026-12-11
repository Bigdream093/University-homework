import {
  assert,
  loadRouteGuard,
  mountView,
  readSession,
  readToken,
  restoreSession,
  test,
} from '../../_app/test/web/helpers/frontend-regressions.js'

test('会话：启动时迁移旧键，刷新后从单条记录恢复', async () => {
  await mountView('source/001-identity/web/LoginView.vue')
  const user = { id: 2, role: 'student' }
  localStorage.setItem('hw_user', JSON.stringify(user))
  localStorage.setItem('hw_token', 'legacy-token')
  restoreSession()
  assert.equal(localStorage.getItem('hw_user'), null)
  assert.equal(localStorage.getItem('hw_token'), null)
  const saved = localStorage.getItem('hw_session')
  assert.deepEqual(JSON.parse(saved), { token: 'legacy-token', user })

  localStorage.removeItem('hw_session')
  restoreSession()
  assert.equal(readSession()?.user ?? null, null)
  localStorage.setItem('hw_session', saved)
  restoreSession()
  assert.equal(readToken(), 'legacy-token')
  assert.deepEqual(readSession()?.user ?? null, user)
})

test('会话：损坏的用户 JSON 清除会话，受保护页退回登录', async () => {
  await mountView('source/001-identity/web/LoginView.vue')
  localStorage.setItem('hw_user', '{broken')
  localStorage.setItem('hw_token', 'token')
  restoreSession()
  assert.equal(readSession()?.user ?? null, null)
  assert.equal(readToken(), '')
  assert.deepEqual(
    loadRouteGuard()({ path: '/student/courses', fullPath: '/student/courses', meta: {} }),
    { path: '/login', query: { redirect: '/student/courses' } },
  )
})
