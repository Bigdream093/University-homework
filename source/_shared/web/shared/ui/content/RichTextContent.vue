<script setup>
import './richText.css'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import api from '../../base/api/apiRequest.js'
import { renderContent } from './richText.js'

const props = defineProps({
  content: { type: String, default: '' },
  format: { type: String, default: 'html' },
})
const root = ref(null)
const revision = ref(0)
const failed = ref(false)
const html = computed(() => renderContent(props.content, props.format))
const imagePreviewOpen = ref(false)
const imagePreviewSrc = ref('')
const imagePreviewAlt = ref('图片预览')
let generation = 0
let controller
const urls = new Set()
function clear() {
  controller?.abort()
  for (const url of urls) URL.revokeObjectURL(url)
  urls.clear()
  imagePreviewOpen.value = false
  imagePreviewSrc.value = ''
}
function previewImage(event) {
  if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return
  const image = event.target?.closest?.('img')
  if (!image || !root.value?.contains(image)) return
  event.preventDefault()
  const src = image.currentSrc || image.getAttribute('src') || ''
  if (!src) return
  imagePreviewSrc.value = src
  imagePreviewAlt.value = image.alt || '图片预览'
  imagePreviewOpen.value = true
}
watch(
  [html, revision],
  async () => {
    const current = ++generation
    clear()
    failed.value = false
    controller = new AbortController()
    const signal = controller.signal
    await nextTick()
    if (current !== generation) return
    const images = [...(root.value?.querySelectorAll('img[data-editor-src]') || [])]
    for (const image of root.value?.querySelectorAll('img') || []) {
      image.tabIndex = 0
      image.setAttribute('role', 'button')
      image.setAttribute('aria-label', `${image.alt || '图片'}，按回车键放大查看`)
    }
    const sources = [...new Set(images.map((image) => image.dataset.editorSrc))]
    let cursor = 0
    await Promise.all(
      Array.from({ length: Math.min(4, sources.length) }, async () => {
        while (cursor < sources.length && !signal.aborted) {
          const src = sources[cursor++]
          const targets = images.filter((image) => image.dataset.editorSrc === src)
          try {
            const { data } = await api.get(src.slice(4), { responseType: 'blob', signal })
            if (current !== generation) return
            const url = URL.createObjectURL(data)
            urls.add(url)
            for (const image of targets) image.src = url
          } catch {
            if (!signal.aborted) {
              failed.value = true
              for (const image of targets) image.alt = '图片加载失败'
            }
          }
        }
      }),
    )
  },
  { immediate: true, flush: 'post' },
)
onBeforeUnmount(() => {
  generation++
  clear()
})
</script>

<template>
  <div
    ref="root"
    class="rich-text-content"
    :class="{ plain: format !== 'html', 'rich-document': format === 'html' }"
    @click="previewImage"
    @keydown="previewImage"
    v-html="html"
  ></div>
  <el-button v-if="failed" @click="revision++">重新加载图片</el-button>
  <el-dialog v-model="imagePreviewOpen" title="图片预览" width="min(1100px, 94vw)" append-to-body>
    <img class="rich-text-image-preview" :src="imagePreviewSrc" :alt="imagePreviewAlt" />
  </el-dialog>
</template>

<style scoped>
.rich-text-content {
  min-width: 0;
  overflow-x: auto;
  overflow-wrap: anywhere;
}
.rich-text-content.plain {
  white-space: pre-wrap;
  line-height: 1.8;
}
.rich-text-content :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;

  border-radius: 6px;
  cursor: zoom-in;
}
.rich-text-content :deep(img:focus-visible) {
  outline: 3px solid var(--color-focus);
  outline-offset: 3px;
}
.rich-text-image-preview {
  display: block;
  max-width: 100%;
  max-height: 78vh;
  margin: 0 auto;
  object-fit: contain;
}
</style>
