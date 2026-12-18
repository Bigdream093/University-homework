<script setup>
import { computed, ref, watch } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import api from '../../base/api/apiRequest.js'
const props = defineProps(nodeViewProps)
const src = computed(() => props.node.attrs.src)
const uploads = props.editor.storage.image
const job = computed(() => uploads.jobs.get(src.value))
const url = ref(''),
  failed = ref(false),
  revision = ref(0),
  dragWidth = ref(null),
  preview = ref(false),
  frame = ref(null)
watch(
  [src, revision],
  async ([value], _, cleanup) => {
    url.value = ''
    failed.value = false
    if (!value || value.startsWith('pending:')) return
    if (/^https:\/\//i.test(value)) {
      url.value = value
      return
    }
    if (!value.startsWith('/api/editor-images/')) {
      failed.value = true
      return
    }
    const controller = new AbortController()
    let objectUrl
    cleanup(() => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    })
    try {
      const { data } = await api.get(value.slice(4), {
        responseType: 'blob',
        signal: controller.signal,
      })
      if (!controller.signal.aborted) {
        objectUrl = URL.createObjectURL(data)
        url.value = objectUrl
      }
    } catch {
      if (!controller.signal.aborted) failed.value = true
    }
  },
  { immediate: true },
)
function replace(event) {
  const file = event.target.files[0]
  if (file) props.updateAttributes({ src: uploads.queue(file), alt: file.name })
  event.target.value = ''
}
function resize(event, corner) {
  const handle = event.currentTarget
  const box = frame.value.getBoundingClientRect()
  const available = frame.value.parentElement.clientWidth
  const scale = (corner.endsWith('l') ? -1 : 1) * (props.node.attrs.align === 'center' ? 2 : 1)
  handle.setPointerCapture(event.pointerId)
  handle.onpointermove = (e) => {
    dragWidth.value =
      Math.max(
        5,
        Math.min(
          100,
          Math.round(((box.width + (e.clientX - event.clientX) * scale) * 100) / available),
        ),
      ) + '%'
  }
  handle.onlostpointercapture = () => {
    if (dragWidth.value) props.updateAttributes({ width: dragWidth.value })
    dragWidth.value = null
    handle.onpointermove = handle.onlostpointercapture = null
  }
}
</script>
<template>
  <NodeViewWrapper class="rich-image" :class="{ selected }" contenteditable="false">
    <div v-if="selected || job || failed" class="image-tools" @mousedown.stop @click.stop>
      <template v-if="job">
        <span role="status">{{
          job.error || (job.controller ? '上传中 ' + job.progress + '%' : '等待上传')
        }}</span>
        <button v-if="job.error && job.retryable" type="button" @click="uploads.retry(src)">
          重试上传
        </button>
      </template>
      <button v-else-if="failed" type="button" @click="revision++">图片加载失败，重新加载</button>
      <template v-else>
        <button
          v-for="n in [25, 50, 75, 100]"
          :key="n"
          type="button"
          @click="updateAttributes({ width: n + '%' })"
        >
          {{ n }}%
        </button>
        <button
          v-for="(label, key) in { left: '靠左', center: '居中', right: '靠右' }"
          :key="key"
          type="button"
          :aria-pressed="node.attrs.align === key"
          @click="updateAttributes({ align: key })"
        >
          {{ label }}
        </button>
      </template>
      <label
        >替换图片<input
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          @change="replace"
      /></label>
      <button type="button" @click="deleteNode">
        {{ job?.error ? '移除失败图片' : '删除图片' }}
      </button>
    </div>
    <div
      v-if="url && !failed"
      ref="frame"
      class="image-frame"
      :data-align="node.attrs.align"
      :style="{ width: dragWidth || node.attrs.width || 'fit-content' }"
    >
      <img
        :src="url"
        :alt="node.attrs.alt || '图片'"
        draggable="false"
        @error="failed = true"
        @click="editor.commands.setNodeSelection(getPos())"
        @dblclick.prevent="preview = true"
      />
      <template v-if="selected"
        ><span
          v-for="corner in ['tl', 'tr', 'bl', 'br']"
          :key="corner"
          :class="['grip', corner]"
          @pointerdown.stop.prevent="resize($event, corner)"
      /></template>
    </div>
    <span v-else-if="!job && !failed">图片加载中…</span>
    <el-dialog
      v-if="preview"
      v-model="preview"
      title="查看大图"
      append-to-body
      width="min(1100px,94vw)"
      ><img style="max-width: 100%" :src="url" alt="图片预览"
    /></el-dialog>
  </NodeViewWrapper>
</template>
<style scoped>
.rich-image {
  display: block;
  margin: 12px 0;
  text-indent: 0;
  line-height: 1.5;
}
.image-frame {
  position: relative;
  max-width: 100%;
}
.image-frame img {
  display: block;
  width: 100%;
  height: auto;
  cursor: zoom-in;
}
.selected .image-frame {
  outline: 2px solid var(--color-primary);
}
.image-tools {
  position: sticky;
  top: 82px;
  z-index: 5;
  display: flex;
  gap: 5px;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  width: fit-content;
  margin: 6px auto;
  padding: 6px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 7px;
  font-size: 13px;
}
.image-tools button,
.image-tools label {
  background: var(--color-surface-subtle);
  color: var(--color-text);
  border: 0;
  border-radius: 4px;
  cursor: pointer;
  padding: 4px 7px;
  font: inherit;
}
.image-tools button:hover,
.image-tools [aria-pressed='true'] {
  color: var(--color-primary);
  background: var(--color-primary-soft);
}
.grip {
  position: absolute;
  width: 11px;
  height: 11px;
  touch-action: none;
  background: var(--color-primary);
  border: 1px solid white;
  cursor: nwse-resize;
}
.tl,
.tr {
  top: -5px;
}
.bl,
.br {
  bottom: -5px;
}
.tl,
.bl {
  left: -5px;
}
.tr,
.br {
  right: -5px;
}
.tr,
.bl {
  cursor: nesw-resize;
}
</style>
