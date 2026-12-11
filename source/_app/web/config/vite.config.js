import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import ElementPlus from 'unplugin-element-plus/vite'

const source = fileURLToPath(new URL('../../../', import.meta.url))
const help = fileURLToPath(new URL('../../../../docs/help/', import.meta.url))

export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  plugins: [vue(), Components({ resolvers: [ElementPlusResolver()], dts: false }), ElementPlus()],
  resolve: { dedupe: ['vue', 'vue-router', 'element-plus'] },
  server: {
    port: 12345,
    strictPort: true,
    fs: { allow: [source, help] },
  },
  preview: { port: 12345, strictPort: true },
  build: { outDir: 'dist' },
})
