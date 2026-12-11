import { expect } from '@playwright/test'

export async function loginActor(request, username) {
  const response = await request.post('/api/auth/login', {
    data: { username, password: '123456' },
  })
  expect(response.ok(), '登录测试账号 ' + username).toBeTruthy()
  return response.json()
}
