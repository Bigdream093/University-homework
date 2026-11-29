import { reactive } from 'vue'
import axios from 'axios'
import { clearSession, readSession } from '../session/userSession.js'

const api = axios.create({ baseURL: '/api', timeout: 30000 })
let redirectingToLogin = false
const requestSessions = new WeakMap()
api.interceptors.request.use((config) => {
  const session = readSession()
  requestSessions.set(config, session)
  if (session) config.headers.Authorization = `Bearer ${session.token}`
  return config
})

async function handleApiResponseError(error) {
  const data = error.response?.data
  if (data instanceof Blob) {
    try {
      const text = await data.text()
      error.response.data = JSON.parse(text)
    } catch {
      // Keep the original Blob when the server did not return JSON.
    }
  }
  const skipSessionExpiry = error.config?.skipSessionExpiry === true
  const session = requestSessions.get(error.config)
  if (
    error.response?.status === 401 &&
    !skipSessionExpiry &&
    session !== undefined &&
    clearSession(session)
  ) {
    if (!redirectingToLogin && location.pathname !== '/login') {
      redirectingToLogin = true
      const current = `${location.pathname}${location.search}${location.hash}`
      location.assign(`/login?redirect=${encodeURIComponent(current)}`)
      window.setTimeout(() => {
        redirectingToLogin = false
      }, 1500)
    }
  }
  return Promise.reject(error)
}

api.interceptors.response.use((response) => response, handleApiResponseError)
export default api

export function messageOf(error) {
  return error.response?.data?.message || error.message || '操作失败'
}

export const clientPolicy = reactive({ limits: {}, previewExtensions: [] })
export async function loadClientPolicy() {
  const { data } = await api.get('/client-policy', { skipSessionExpiry: true })
  if (
    !data ||
    !Number.isFinite(data.chunkBytes) ||
    data.chunkBytes <= 0 ||
    !Number.isFinite(data.requiredAnswerMaxChars) ||
    !data.limits ||
    !Array.isArray(data.previewExtensions)
  )
    throw new Error('服务配置加载失败')
  Object.assign(clientPolicy, data)
}
