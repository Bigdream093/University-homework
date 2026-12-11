import test, { after } from 'node:test'

import assert from 'node:assert/strict'

import { fileURLToPath } from 'node:url'

import { createServer } from 'vite'

import { reactive } from 'vue'

import { mountView, nodes, textOf, settle, waitFor } from '../helpers/view-harness.js'

const server = await createServer({
  configFile: fileURLToPath(new URL('../../../web/config/vite.config.js', import.meta.url)),
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
})

after(() => server.close())

const { loadHelpChapters } = await server.ssrLoadModule(
  fileURLToPath(new URL('../../../../../docs/help/manual.js', import.meta.url)),
)

function helpDependencies(route, user = null, loader = loadHelpChapters) {
  return {
    'manual.js': { loadHelpChapters: loader },
    'userSession.js': { readSession: () => (user ? { user } : null) },
    'vue-router': {
      useRoute: () => route,
      useRouter: () => ({
        replace: (target) => Object.assign(route, target),
        push: () => {},
      }),
    },
  }
}

export {
  test,
  after,
  assert,
  fileURLToPath,
  createServer,
  reactive,
  mountView,
  nodes,
  textOf,
  settle,
  waitFor,
  server,
  loadHelpChapters,
  helpDependencies,
}
