export async function loginForTest(request, app, username, password = '123456', headers = {}) {
  let loginRequest = request(app).post('/api/auth/login')
  for (const [name, value] of Object.entries(headers)) loginRequest = loginRequest.set(name, value)
  const result = await loginRequest.send({ username, password })
  if (result.status !== 200)
    throw new Error(`测试账号登录失败：${username}（${result.status}）`)
  return result
}
