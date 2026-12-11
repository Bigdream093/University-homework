import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { config } from '../src/config.js'
import { app, configureHttpServer, startApplicationMaintenance } from '../src/server.js'

const development = await createServer({
  configFile: fileURLToPath(new URL('../../web/config/vite.config.js', import.meta.url)),
  server: { host: '0.0.0.0', port: config.port },
  plugins: [
    {
      name: 'course-assistant-api',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (/^\/api(?:[/?]|$)/.test(req.url || '')) return app(req, res)
          next()
        })
      },
    },
  ],
})

configureHttpServer(development.httpServer)
startApplicationMaintenance(development.httpServer)
await development.listen()
development.printUrls()
