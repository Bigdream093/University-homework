import { createApp } from 'vue'
import '../../../_shared/web/shared/ui/styles/global.css'
import App from './App.vue'
import router from './page-routes.js'
import { initializeSession } from '../../../_shared/web/shared/base/session/userSession.js'

import { loadClientPolicy } from '../../../_shared/web/shared/base/api/apiRequest.js'

initializeSession()
async function start() {
  try {
    await loadClientPolicy()
    document.querySelector('#app').classList.remove('startup-error')
    createApp(App).use(router).mount('#app')
  } catch {
    const root = document.querySelector('#app')
    root.classList.add('startup-error')
    root.textContent = '暂时无法连接服务，请重试。'
    const retry = document.createElement('button')
    retry.textContent = '重新连接'
    retry.onclick = start
    root.append(retry)
  }
}
start()
