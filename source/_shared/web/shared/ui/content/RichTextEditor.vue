<script setup>
import { computed, onBeforeUnmount, ref, reactive, watch } from 'vue'
import { EditorContent, VueNodeViewRenderer, useEditor, Extension } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import TextAlign from '@tiptap/extension-text-align'
import { Color, TextStyle, FontFamily, FontSize } from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  RefreshLeft,
  RefreshRight,
  Picture,
  Grid,
  FullScreen,
  View,
  Link as LinkIcon,
} from '@element-plus/icons-vue'
import api, { clientPolicy, messageOf } from '../../base/api/apiRequest.js'
import RichTextImageNode from './RichTextImageNode.vue'
import RichTextContent from './RichTextContent.vue'
import { fonts, sizes, heights, transferImages, pasteDocument } from './richTextPaste.js'
import './richText.css'

const props = defineProps({
  courseId: { type: [String, Number], required: true },
  label: { type: String, default: '富文本正文' },
})
const model = defineModel({ type: String, required: true })
const emit = defineEmits(['busy'])
const fullscreen = ref(false),
  preview = ref(false),
  picker = ref(null),
  dragging = ref(false)
const tableOpen = ref(false),
  rows = ref(3),
  cols = ref(3)
const jobs = reactive(new Map())
const maxMB = clientPolicy.editorImageMaxBytes / 1024 / 1024
let serial = 0,
  lastEditorHtml = model.value || ''
function queue(file) {
  const key = 'pending:' + ++serial
  jobs.set(key, {
    file,
    progress: 0,
    error: !file
      ? '无法读取原图，请替换或移除'
      : !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
          file.size > clientPolicy.editorImageMaxBytes
        ? '仅支持 JPG、PNG、WebP，单张不超过 ' + maxMB + ' MB'
        : '',
  })
  return key
}
// Reconcile against live nodes rather than the original cursor, including undo and deletion.
function reconcile(current) {
  const active = new Set()
  current.state.doc.descendants((node) => {
    if (node.type.name === 'image' && node.attrs.src?.startsWith('pending:'))
      active.add(node.attrs.src)
  })
  for (const [key, job] of jobs)
    if (!active.has(key)) {
      job.controller?.abort()
      jobs.delete(key)
    }
  for (const key of active) if (!jobs.has(key)) jobs.set(key, { error: '请重新选择图片' })
  emit('busy', active.size > 0)
  let slots = 3 - [...jobs.values()].filter((item) => item.controller).length
  for (const [key, job] of jobs) {
    if (!slots) break
    if (!job.controller && !job.error && job.file) {
      slots--
      upload(key, job)
    }
  }
}
async function upload(key, job) {
  const controller = new AbortController()
  job.controller = controller
  const body = new FormData()
  body.append('file', job.file, job.file.name || '插图.png')
  try {
    const { data } = await api.post('/courses/' + props.courseId + '/editor-images', body, {
      signal: controller.signal,
      onUploadProgress: (e) => {
        job.progress = Math.min(99, Math.round((e.loaded / (e.total || job.file.size)) * 100))
      },
    })
    if (controller.signal.aborted) return
    const current = editor.value
    const tr = current.state.tr
    current.state.doc.descendants((node, pos) => {
      if (node.type.name === 'image' && node.attrs.src === key)
        tr.setNodeMarkup(pos, null, { ...node.attrs, src: data.url })
    })
    if (tr.docChanged) current.view.dispatch(tr.setMeta('addToHistory', false))
  } catch (error) {
    if (controller.signal.aborted) return
    job.error = messageOf(error)
    job.controller = null
    job.retryable = true
    reconcile(editor.value)
  }
}
const AuthImage = Image.extend({
  addStorage() {
    return {
      jobs,
      queue,
      retry(key) {
        const job = jobs.get(key)
        job.error = ''
        job.progress = 0
        reconcile(editor.value)
      },
    }
  },
  addAttributes() {
    return {
      ...this.parent(),
      align: {
        default: 'center',
        parseHTML: (el) =>
          ['left', 'right'].includes(el.getAttribute('align'))
            ? el.getAttribute('align')
            : 'center',
      },
    }
  },
  addNodeView() {
    return VueNodeViewRenderer(RichTextImageNode)
  },
})
const paragraphs = Extension.create({
  name: 'paragraphLayout',
  addGlobalAttributes() {
    return [
      {
        types: ['heading', 'paragraph'],
        attributes: {
          spacing: {
            default: null,
            parseHTML: (e) =>
              heights.includes(Number(e.style.lineHeight)) ? e.style.lineHeight : null,
            renderHTML: (a) => (a.spacing ? { style: 'line-height:' + a.spacing } : {}),
          },
          indent: {
            default: false,
            parseHTML: (e) => e.style.textIndent === '2em',
            renderHTML: (a) => (a.indent ? { style: 'text-indent:2em' } : {}),
          },
        },
      },
    ]
  },
})
const editor = useEditor({
  content: model.value || '',
  extensions: [
    StarterKit.configure({ link: false, underline: false, heading: { levels: [1, 2, 3, 4] } }),
    Underline,
    Link.configure({ openOnClick: false, autolink: true, defaultProtocol: 'https' }),
    AuthImage,
    TableKit.configure({ table: { resizable: true, lastColumnResizable: true } }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    paragraphs,
    TextStyle,
    FontFamily,
    FontSize,
    Color,
    Highlight.configure({ multicolor: true }),
  ],
  editorProps: {
    attributes: {
      class: 'rich-editor-surface rich-document',
      role: 'textbox',
      'aria-label': props.label,
      'aria-multiline': 'true',
    },
    handlePaste(view, event) {
      if (!event.clipboardData) return false
      const html = pasteDocument(event.clipboardData, queue)
      if (!html) return false
      const selection = view.state.selection
      if (selection.node?.type.name === 'image')
        editor.value.commands.insertContentAt(selection.to, html)
      else editor.value.commands.insertContent(html)
      reconcile(editor.value)
      return true
    },
  },
  onUpdate: ({ editor: current }) => {
    lastEditorHtml = current.getHTML()
    model.value = lastEditorHtml
    reconcile(current)
  },
})
watch(model, (value) => {
  const next = value || ''
  if (editor.value && next !== lastEditorHtml) {
    lastEditorHtml = next
    editor.value.commands.setContent(next, { emitUpdate: false })
    reconcile(editor.value)
  }
})
function command(run) {
  run(editor.value.chain().focus()).run()
}
function layout(attrs) {
  command((c) => c.updateAttributes('paragraph', attrs).updateAttributes('heading', attrs))
}
const block = computed(
  () =>
    editor.value?.getAttributes(editor.value.isActive('heading') ? 'heading' : 'paragraph') || {},
)
const style = computed(() => editor.value?.getAttributes('textStyle') || {})
const marks = [
  ['bold', '加粗', 'B', 'toggleBold'],
  ['italic', '斜体', 'I', 'toggleItalic'],
  ['underline', '下划线', 'U', 'toggleUnderline'],
  ['strike', '删除线', 'S', 'toggleStrike'],
]
async function setLink() {
  try {
    const { value } = await ElMessageBox.prompt(
      '输入网址或 mailto 邮箱链接，留空移除链接',
      '编辑链接',
      {
        inputValue: editor.value.getAttributes('link').href || '',
        inputValidator: (v) =>
          !v?.trim() ||
          /^(https?:\/\/[^\s/]+[^\s]*|mailto:[^\s@]+@[^\s@]+)$/i.test(v.trim()) ||
          '请输入完整的 http、https 或 mailto 地址',
      },
    )
    const href = value?.trim()
    command((c) =>
      !href
        ? c.extendMarkRange('link').unsetLink()
        : editor.value.state.selection.empty && !editor.value.isActive('link')
          ? c.insertContent({
              type: 'text',
              text: href,
              marks: [{ type: 'link', attrs: { href } }],
            })
          : c.extendMarkRange('link').setLink({ href }),
    )
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') ElMessage.error(messageOf(error))
  }
}
function insertImages(files, position) {
  if (!files.length) return
  const nodes = files.map((file) => ({
    type: 'image',
    attrs: { src: queue(file), alt: file.name || '图片' },
  }))
  command((c) => c.insertContentAt(position ?? editor.value.state.selection.to, nodes))
  reconcile(editor.value)
}
function choose(event) {
  insertImages([...event.target.files])
  event.target.value = ''
}
function onDragOver(event) {
  if ([...(event.dataTransfer?.types || [])].includes('Files')) {
    event.preventDefault()
    dragging.value = true
  }
}
function onDrop(event) {
  dragging.value = false
  const files = transferImages(event.dataTransfer)
  if (!files.length) return
  event.preventDefault()
  insertImages(
    files,
    editor.value.view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos,
  )
}
function insertTable(r, c) {
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 1 || c < 1 || r > 50 || c > 20)
    return ElMessage.warning('请输入 1–50 行、1–20 列')
  command((chain) => chain.insertTable({ rows: r, cols: c, withHeaderRow: true }))
  tableOpen.value = false
}
function equalColumns() {
  const { state, view } = editor.value
  const { $from } = state.selection
  for (let d = $from.depth; d > 0; d--)
    if ($from.node(d).type.name === 'table') {
      const tr = state.tr
      $from.node(d).descendants((node, pos) => {
        if (node.type.name === 'table') return false
        if (['tableHeader', 'tableCell'].includes(node.type.name))
          tr.setNodeMarkup($from.start(d) + pos, null, { ...node.attrs, colwidth: null })
      })
      view.dispatch(tr)
      break
    }
}
onBeforeUnmount(() => {
  for (const job of jobs.values()) job.controller?.abort()
  editor.value?.destroy()
  emit('busy', false)
})
</script>
<template>
  <div
    class="rich-text-editor"
    :class="{ fullscreen, dragging }"
    @dragover="onDragOver"
    @dragleave="dragging = false"
    @drop="onDrop"
  >
    <div v-if="editor" class="editor-toolbar" role="group" aria-label="正文格式">
      <div class="tools">
        <button
          type="button"
          title="撤销 (Ctrl+Z)"
          aria-label="撤销"
          :disabled="!editor.can().undo()"
          @click="command((c) => c.undo())"
        >
          <RefreshLeft />
        </button>
        <button
          type="button"
          title="重做 (Ctrl+Y)"
          aria-label="重做"
          :disabled="!editor.can().redo()"
          @click="command((c) => c.redo())"
        >
          <RefreshRight />
        </button>
        <select
          aria-label="段落格式"
          :value="block.level || 0"
          @change="
            command((c) =>
              $event.target.value === '0'
                ? c.setParagraph()
                : c.setHeading({ level: Number($event.target.value) }),
            )
          "
        >
          <option value="0">正文</option>
          <option v-for="n in block.level === 4 ? 4 : 3" :key="n" :value="n">标题 {{ n }}</option>
        </select>
        <select
          aria-label="字体"
          :value="style.fontFamily || ''"
          @change="
            command((c) =>
              $event.target.value ? c.setFontFamily($event.target.value) : c.unsetFontFamily(),
            )
          "
        >
          <option value="">默认字体</option>
          <option v-for="f in fonts" :key="f">{{ f }}</option>
        </select>
        <select
          aria-label="字号"
          :value="style.fontSize || ''"
          @change="
            command((c) =>
              $event.target.value ? c.setFontSize($event.target.value) : c.unsetFontSize(),
            )
          "
        >
          <option value="">默认字号</option>
          <option v-for="n in sizes" :key="n">{{ n }}px</option>
        </select>
        <button
          v-for="[mark, label, symbol, action] in marks"
          :key="mark"
          type="button"
          :title="label"
          :aria-label="label"
          :class="mark"
          :aria-pressed="editor.isActive(mark)"
          @click="command((c) => c[action]())"
        >
          {{ symbol }}
        </button>
        <label title="文字颜色"
          >文字色<input
            type="color"
            aria-label="自定义文字颜色"
            list="text-colors"
            @input="command((c) => c.setColor($event.target.value))"
        /></label>
        <datalist id="text-colors">
          <option
            v-for="color in ['#222222', '#c43535', '#2056bc', '#138060', '#ee861a']"
            :key="color"
            :value="color"
          />
        </datalist>
        <button type="button" title="恢复默认文字色" @click="command((c) => c.unsetColor())">
          默认色
        </button>
        <select
          aria-label="高亮"
          :value="editor.getAttributes('highlight').color || ''"
          @change="
            command((c) =>
              $event.target.value
                ? c.setHighlight({ color: $event.target.value })
                : c.unsetHighlight(),
            )
          "
        >
          <option value="">无高亮</option>
          <option value="#fff19a">浅黄</option>
          <option value="#bbf7d0">浅绿</option>
          <option value="#bfdbfe">浅蓝</option>
        </select>
        <button type="button" @click="command((c) => c.unsetAllMarks().clearNodes())">
          清除格式
        </button>
      </div>
      <div class="tools">
        <button
          v-for="(label, key) in {
            left: '左对齐',
            center: '居中',
            right: '右对齐',
            justify: '两端对齐',
          }"
          :key="key"
          type="button"
          :title="label"
          :aria-label="label"
          :aria-pressed="(block.textAlign || 'left') === key"
          @click="command((c) => c.setTextAlign(key))"
        >
          <svg viewBox="0 0 18 18" :style="{ transform: key === 'right' ? 'scaleX(-1)' : '' }">
            <path
              stroke="currentColor"
              stroke-width="1.6"
              :d="
                'M1 3H17M1 11H17' +
                (key === 'justify'
                  ? 'M1 7H17M1 15H17'
                  : key === 'center'
                    ? 'M4 7H14M4 15H14'
                    : 'M1 7H12M1 15H12')
              "
            />
          </svg>
        </button>
        <select
          aria-label="行距"
          :value="block.spacing || 1.75"
          @change="layout({ spacing: $event.target.value })"
        >
          <option v-for="n in heights" :key="n" :value="n">{{ n }} 倍行距</option>
        </select>
        <button
          type="button"
          :aria-pressed="!!block.indent"
          title="首行缩进两字符"
          @click="layout({ indent: !block.indent })"
        >
          首行缩进
        </button>
        <button
          type="button"
          aria-label="项目符号"
          title="项目符号"
          :aria-pressed="editor.isActive('bulletList')"
          @click="command((c) => c.toggleBulletList())"
        >
          • ☰
        </button>
        <button
          type="button"
          aria-label="编号"
          title="编号"
          :aria-pressed="editor.isActive('orderedList')"
          @click="command((c) => c.toggleOrderedList())"
        >
          1 ☰
        </button>
        <button type="button" title="插入图片" aria-label="插入图片" @click="picker.click()">
          <Picture />图片
        </button>
        <el-popover
          v-model:visible="tableOpen"
          trigger="click"
          :width="284"
          :teleported="!fullscreen"
        >
          <template #reference
            ><button type="button" title="插入表格" aria-label="插入表格">
              <Grid />表格
            </button></template
          >
          <div class="table-grid">
            <button
              v-for="i in 64"
              :key="i"
              type="button"
              :aria-label="Math.ceil(i / 8) + ' 行 ' + (((i - 1) % 8) + 1) + ' 列'"
              :class="{ lit: i <= rows * 8 && (i - 1) % 8 < cols }"
              @mouseenter="[rows, cols] = [Math.ceil(i / 8), ((i - 1) % 8) + 1]"
              @click="insertTable(Math.ceil(i / 8), ((i - 1) % 8) + 1)"
            />
          </div>
          <label
            >行 <input v-model.number="rows" type="number" min="1" max="50" style="width: 48px"
          /></label>
          <label
            >列 <input v-model.number="cols" type="number" min="1" max="20" style="width: 48px"
          /></label>
          <el-button size="small" @click="insertTable(rows, cols)">确认插入</el-button>
        </el-popover>
        <button type="button" title="链接" aria-label="链接" @click="setLink"><LinkIcon /></button>
        <button type="button" :disabled="jobs.size > 0" @click="preview = true">
          <View />学生端预览
        </button>
        <button type="button" @click="fullscreen = !fullscreen">
          <FullScreen />{{ fullscreen ? '退出全屏' : '全屏编辑' }}
        </button>
        <input
          ref="picker"
          class="file-picker"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          @change="choose"
        />
      </div>
      <div v-if="editor.isActive('table')" class="tools">
        <button
          v-for="(label, action) in {
            addRowAfter: '下方加行',
            addColumnAfter: '右侧加列',
            deleteRow: '删除行',
            deleteColumn: '删除列',
            mergeCells: '合并单元格',
            splitCell: '拆分单元格',
            toggleHeaderRow: '切换表头',
            deleteTable: '删除表格',
          }"
          :key="action"
          type="button"
          :disabled="!editor.can()[action]()"
          @click="command((c) => c[action]())"
        >
          {{ label }}
        </button>
        <button type="button" @click="equalColumns">平均列宽</button>
      </div>
    </div>
    <div class="editor-frame">
      <EditorContent :editor="editor" />
      <div v-if="dragging" class="drop-mask">松开即可插入图片</div>
    </div>
    <p class="editor-hint">
      可粘贴 Word 图文、截图或拖入图片。支持 JPG、PNG、WebP，单张不超过 {{ maxMB }} MB。按
      Ctrl+Shift+V 仅粘贴文字。
    </p>
    <p v-if="jobs.size" role="status" class="editor-hint">
      还有
      {{ jobs.size }} 张图片待处理，可继续编辑。请等待上传完成，或在原位重试、替换或移除后保存。
    </p>
    <el-dialog
      v-model="preview"
      title="学生端预览"
      width="min(960px,94vw)"
      append-to-body
      destroy-on-close
      ><RichTextContent :content="model"
    /></el-dialog>
  </div>
</template>
<style scoped>
.rich-text-editor {
  width: 100%;
  min-width: 0;
  line-height: 1.5;
}
.fullscreen {
  position: fixed;
  inset: 0;
  z-index: 1000;
  padding: 14px;
  background: var(--color-surface);
  overflow: auto;
}
.fullscreen > * {
  max-width: 1060px;
  margin-inline: auto;
}
.editor-toolbar {
  position: sticky;
  top: 0;
  z-index: 12;
  background: var(--color-surface);
  padding: 6px;
  border: 1px solid var(--color-border);
  border-radius: 8px 8px 0 0;
}
.tools,
.tools button,
.tools label {
  display: flex;
  align-items: center;
  gap: 4px;
}
.tools {
  flex-wrap: wrap;
}
.tools + .tools {
  margin-top: 5px;
}
.tools button,
.tools select,
.tools label {
  min-height: 28px;
  padding: 3px 7px;
  border-radius: 5px;
  border: 1px solid transparent;
  font-size: 13px;
  color: var(--color-text);
  background: transparent;
  cursor: pointer;
}
.tools select {
  border-color: var(--color-border);
  background: var(--color-surface);
}
.tools svg {
  width: 16px;
  height: 16px;
}
.tools .bold {
  font-weight: 800;
}
.tools .italic {
  font-style: italic;
}
.tools .underline {
  text-decoration: underline;
}
.tools .strike {
  text-decoration: line-through;
}
.tools button:hover,
.tools button[aria-pressed='true'],
.table-grid .lit {
  background: var(--color-primary-soft);
  color: var(--color-primary);
}
.tools button:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.tools input[type='color'] {
  width: 23px;
  padding: 0;
  border: 0;
  height: 22px;
}
.table-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 3px;
  margin-bottom: 12px;
}
.table-grid button {
  background: transparent;
  border: 1px solid var(--color-border-control);
  height: 21px;
  cursor: pointer;
}
.file-picker {
  display: none;
}
.editor-frame {
  position: relative;
  overflow-x: auto;
  border: 1px solid var(--color-border);
  border-top: 0;
  background: var(--color-surface);
}
.rich-text-editor :deep(.rich-editor-surface) {
  min-height: 380px;
  padding: 16px;
  box-sizing: border-box;
  outline: none;
}
@media (max-width: 640px) {
  .editor-toolbar {
    position: static;
  }
}
.rich-text-editor :deep(.selectedCell::after) {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  content: '';
  background: var(--color-primary-soft);
}
.rich-text-editor :deep(.column-resize-handle) {
  position: absolute;
  top: 0;
  right: -2px;
  bottom: -2px;
  width: 4px;
  z-index: 4;
  background: var(--color-primary);
  pointer-events: none;
}
.rich-text-editor :deep(.resize-cursor) {
  cursor: col-resize;
}
.rich-text-editor :deep(img) {
  max-width: 100%;
  height: auto;
}
.drop-mask {
  position: absolute;
  inset: 8px;
  z-index: 10;
  display: grid;
  place-items: center;
  border: 2px dashed var(--color-primary);
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-primary);
  font-weight: 700;
  pointer-events: none;
}
.editor-hint {
  margin: 8px 0;
  color: var(--color-text-muted);
  font-size: 13px;
  line-height: 1.6;
}
.fullscreen .editor-frame {
  min-height: calc(100vh - 150px);
}
.fullscreen :deep(.rich-editor-surface) {
  min-height: calc(100vh - 170px);
}
@media (max-width: 768px) {
  .rich-text-editor :deep(.rich-editor-surface) {
    min-height: 300px;
    padding: 12px;
  }
}
</style>
