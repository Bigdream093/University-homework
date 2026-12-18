<script setup>
import { defineAsyncComponent, nextTick, onScopeDispose, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import LoadErrorRetry from '../../_shared/web/shared/ui/list/LoadErrorRetry.vue'
import { useAsyncList } from '../../_shared/web/shared/ui/list/useAsyncList.js'
import { useRefresh } from '../../_shared/web/shared/ui/list/useRefresh.js'
import { useCollapse } from '../../_shared/web/shared/ui/interaction/useCollapse.js'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import RichTextContent from '../../_shared/web/shared/ui/content/RichTextContent.vue'
import { editableRichText, confirmDiscard } from '../../_shared/web/shared/ui/content/richText.js'
import { isDialogDismissal } from '../../_shared/web/shared/ui/interaction/dialog.js'
const RichTextEditor = defineAsyncComponent(
  () => import('../../_shared/web/shared/ui/content/RichTextEditor.vue'),
)
const imageBusy = ref(false)
let initialForm
async function closeEditor() {
  if (saving.value) return
  if (!(await confirmDiscard(form.value, initialForm, imageBusy.value, ElMessageBox.confirm)))
    return
  dialog.value = false
}
const saving = ref('')
const editingPublished = ref(false)
const noticeCard = useCollapse()
function brief(notice) {
  return notice.status === 'draft'
    ? '未发布'
    : notice.status === 'withdrawn'
      ? `撤回于 ${notice.withdrawn_at || '—'}`
      : `发布于 ${notice.published_at || notice.created_at}`
}
const props = defineProps({
  courseId: { type: [String, Number], required: true },
  mode: {
    type: String,
    default: 'teacher',
    validator: (mode) => ['teacher', 'student'].includes(mode),
  },
  readonly: Boolean,
  active: { type: Boolean, default: true },
})
const dialog = ref(false),
  dialogTitle = ref('发布通知'),
  readersDialog = ref(false),
  readers = ref([]),
  editId = ref(null),
  form = ref({ title: '', content: '', pinned: false })
const emit = defineEmits(['unread-count'])
// 学生列表接口只返回 160 字摘要，展开时按需拉取完整正文。
const details = ref({})
const detailStates = ref({})
let listRevisions = new Map()
// 序号按通知 ID 管理，过期响应不会覆盖当前通知状态。
const readSequences = new Map()
const detailRequests = new Map()
onScopeDispose(() => readSequences.clear())
function nextSequence(id) {
  const value = (readSequences.get(id) || 0) + 1
  readSequences.set(id, value)
  return value
}
function emitUnreadCount(values = notices.value) {
  emit(
    'unread-count',
    values.filter(
      (notice) => notice.status === 'published' && (!notice.is_read || notice.is_updated),
    ).length,
  )
}
const {
  data: notices,
  loading,
  loaded,
  loadError,
  load,
} = useAsyncList(
  async (signal) => {
    const { data } = await api.get(`/courses/${props.courseId}/notices`, { signal })
    return props.mode === 'student' ? data.filter((notice) => notice.status === 'published') : data
  },
  {
    onLoaded(data) {
      if (props.mode !== 'student') return
      details.value = Object.fromEntries(
        data.flatMap((notice) =>
          notice.status === 'published' &&
          details.value[notice.id]?.content_revision === notice.content_revision
            ? [[notice.id, details.value[notice.id]]]
            : [],
        ),
      )
      detailStates.value = Object.fromEntries(
        data.flatMap((notice) =>
          detailStates.value[notice.id]?.revision === notice.content_revision
            ? [[notice.id, detailStates.value[notice.id]]]
            : [],
        ),
      )
      const updated = data.filter(
        (notice) =>
          listRevisions.has(notice.id) && listRevisions.get(notice.id) !== notice.content_revision,
      )
      listRevisions = new Map(data.map((notice) => [notice.id, notice.content_revision]))
      emitUnreadCount(data)
      if (props.active) {
        for (const notice of updated) {
          if (noticeCard.isOpen(notice.id)) void showDetail(notice)
        }
      }
    },
  },
)

async function noticeDetail(notice) {
  const key = `${notice.id}:${notice.content_revision}`
  if (detailRequests.has(key)) return detailRequests.get(key)
  const request = api.get(`/notices/${notice.id}`).then(({ data }) => data)
  detailRequests.set(key, request)
  try {
    return await request
  } finally {
    detailRequests.delete(key)
  }
}
function activeRead(notice, sequence) {
  if (!props.active || sequence !== readSequences.get(notice.id) || !noticeCard.isOpen(notice.id))
    return
  return notices.value.find(
    (item) =>
      item.id === notice.id &&
      item.status === 'published' &&
      item.content_revision === notice.content_revision,
  )
}

function toggle(notice) {
  noticeCard.toggle(notice.id)
  if (props.mode !== 'student') return
  if (noticeCard.isOpen(notice.id)) return showDetail(notice)
  nextSequence(notice.id)
  delete detailStates.value[notice.id]
}

watch(
  () => props.active,
  (active) => {
    if (props.mode !== 'student') return
    for (const notice of notices.value) {
      if (!noticeCard.isOpen(notice.id)) continue
      if (!active) {
        nextSequence(notice.id)
        if (detailStates.value[notice.id]?.loading) delete detailStates.value[notice.id]
      } else if (
        !detailStates.value[notice.id]?.error &&
        (!details.value[notice.id] || !notice.is_read || notice.is_updated)
      ) {
        void showDetail(notice)
      }
    }
  },
)

async function showDetail(notice) {
  if (!props.active || notice.status !== 'published' || detailStates.value[notice.id]?.loading)
    return
  const sequence = nextSequence(notice.id)
  const revision = notice.content_revision
  detailStates.value[notice.id] = { revision, loading: true }
  try {
    const cached = details.value[notice.id]
    const detail =
      cached && cached.content_revision === notice.content_revision
        ? cached
        : await noticeDetail(notice)
    if (!activeRead(notice, sequence)) return
    if (detail.status !== 'published' || detail.content_revision !== notice.content_revision) {
      detailStates.value[notice.id] = { revision, error: '通知已变化，请重试打开正文。' }
      await load()
      return
    }
    details.value[notice.id] = detail
    await nextTick()
    const current = activeRead(notice, sequence)
    if (!current || (current.is_read && !current.is_updated)) return
    await api.post(`/notices/${notice.id}/read`, { revision: detail.content_revision })
    if (!activeRead(notice, sequence)) return
    notices.value = notices.value.map((item) =>
      item.id === notice.id ? { ...item, is_read: true, is_updated: false } : item,
    )
    emitUnreadCount()
  } catch (error) {
    if (!activeRead(notice, sequence)) return
    if (error.response?.status === 404) {
      notices.value = notices.value.filter((item) => item.id !== notice.id)
      delete details.value[notice.id]
      delete detailStates.value[notice.id]
      emitUnreadCount()
      await load()
      return
    }
    detailStates.value[notice.id] = {
      revision,
      error: details.value[notice.id]
        ? '未能标记已读：' + messageOf(error)
        : '正文加载失败：' + messageOf(error),
    }
    if (error.response?.status === 409) await load()
  } finally {
    if (sequence === readSequences.get(notice.id) && detailStates.value[notice.id]?.loading)
      delete detailStates.value[notice.id]
  }
}
function open(notice, republish = false) {
  editId.value = republish ? null : (notice?.id ?? null)
  dialogTitle.value = republish ? '重新发布通知' : editId.value ? '编辑通知' : '发布通知'
  editingPublished.value = Boolean(editId.value && notice.status === 'published')
  form.value = notice
    ? {
        title: notice.title,
        content: editableRichText(notice.content, notice.content_format),
        pinned: Boolean(notice.pinned),
      }
    : { title: '', content: '', pinned: false }
  initialForm = JSON.stringify(form.value)
  dialog.value = true
}
async function save(status) {
  if (saving.value || props.readonly) return
  if (imageBusy.value) return ElMessage.warning('请先完成图片上传')
  if (!form.value.title.trim()) return ElMessage.warning('请填写通知标题')
  const payload = { ...form.value, content_format: 'html', status }
  saving.value = status
  try {
    if (editId.value) await api.put(`/notices/${editId.value}`, payload)
    else await api.post(`/courses/${props.courseId}/notices`, payload)
    dialog.value = false
    ElMessage.success(
      status === 'draft' ? '草稿已保存' : editingPublished.value ? '修改已保存' : '通知已发布',
    )
    load()
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    saving.value = ''
  }
}
async function withdraw(notice) {
  try {
    const { value } = await ElMessageBox.prompt(
      '撤回后通知会从学生列表移除。可填写撤回原因：',
      '撤回通知',
      { inputType: 'textarea' },
    )
    await api.post(`/notices/${notice.id}/withdraw`, { reason: value || '' })
    ElMessage.success('通知已撤回')
    load()
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  }
}
async function remove(notice) {
  try {
    await ElMessageBox.confirm('确定删除这条未发布通知？', '确认', { type: 'warning' })
    await api.delete(`/notices/${notice.id}`)
    load()
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  }
}
async function showReaders(notice) {
  try {
    readers.value = (await api.get(`/notices/${notice.id}/readers`)).data
    readersDialog.value = true
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
async function move(notice, direction) {
  try {
    await api.post(`/notices/${notice.id}/move`, { direction })
    await load()
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
useRefresh(
  load,
  props.mode === 'student' ? { active: () => props.active, minInterval: 15000 } : undefined,
)
</script>
<template>
  <div>
    <div v-if="mode === 'teacher'" class="toolbar">
      <el-button type="primary" :disabled="readonly" @click="open()">发布通知</el-button
      ><span class="hint">已发布通知可修正或撤回，不能回到草稿。点击卡片展开正文和操作。</span>
    </div>
    <LoadErrorRetry v-if="loadError" :message="loadError" @retry="load" />
    <div v-if="loading && !loaded && mode === 'student'" class="empty">正在加载通知…</div>
    <div v-if="notices.length">
      <article
        v-for="(notice, index) in notices"
        :key="notice.id"
        class="collapsible-card"
        :class="mode === 'teacher' ? 'assignment-card' : 'notice-card'"
      >
        <h3 v-if="mode === 'student'" class="notice-heading">
          <button
            type="button"
            class="card-head notice-toggle"
            :aria-expanded="noticeCard.isOpen(notice.id)"
            :aria-controls="`notice-body-${courseId}-${notice.id}`"
            @click="toggle(notice)"
          >
            <span class="notice-badges">
              <span v-if="notice.pinned" class="badge status-neutral">置顶</span>
              <span
                v-if="notice.status === 'published' && !notice.is_read"
                class="badge status-primary"
                >未读</span
              >
              <span v-if="notice.is_updated" class="badge status-info">已更新</span>
            </span>
            <span class="notice-title">{{ notice.title }}</span>
            <span class="hint card-meta">{{ brief(notice) }}</span>
            <span class="card-chevron" aria-hidden="true">{{
              noticeCard.isOpen(notice.id) ? '收起 ▲' : '展开 ▼'
            }}</span>
          </button>
        </h3>
        <div v-else class="card-head" @click="toggle(notice)">
          <span
            class="badge"
            :class="notice.status === 'published' ? 'status-success' : 'status-neutral'"
            >{{ { draft: '草稿', published: '已发布', withdrawn: '已撤回' }[notice.status] }}</span
          ><span v-if="notice.pinned" class="badge status-neutral">置顶</span>
          <h3 class="card-title">{{ notice.title }}</h3>
          <span class="hint card-meta">{{ brief(notice) }}</span
          ><el-button-group v-if="mode === 'teacher'" @click.stop
            ><el-button
              size="small"
              :disabled="readonly || index === 0 || notices[index - 1]?.pinned !== notice.pinned"
              @click="move(notice, 'up')"
              >上移</el-button
            ><el-button
              size="small"
              :disabled="
                readonly ||
                index === notices.length - 1 ||
                notices[index + 1]?.pinned !== notice.pinned
              "
              @click="move(notice, 'down')"
              >下移</el-button
            ></el-button-group
          ><span class="card-chevron">{{
            noticeCard.isOpen(notice.id) ? '收起 ▲' : '展开 ▼'
          }}</span>
        </div>
        <div
          v-if="noticeCard.isOpen(notice.id)"
          :id="mode === 'student' ? `notice-body-${courseId}-${notice.id}` : undefined"
          class="card-body"
        >
          <template v-if="mode === 'student'">
            <RichTextContent
              v-if="details[notice.id]"
              :content="details[notice.id].content"
              :format="details[notice.id].content_format"
            />
            <p v-else class="notice-content">{{ notice.content_preview }}</p>
            <p v-if="detailStates[notice.id]?.loading && !details[notice.id]" role="status">
              正在加载正文…
            </p>
            <div v-else-if="detailStates[notice.id]?.error" class="notice-retry">
              <span role="alert">{{ detailStates[notice.id].error }}</span>
              <el-button size="small" @click="showDetail(notice)">重试</el-button>
            </div>
          </template>
          <template v-else>
            <RichTextContent :content="notice.content" :format="notice.content_format" />
            <div class="assignment-actions">
              <el-button @click="showReaders(notice)">已读名单</el-button
              ><el-button
                v-if="notice.status !== 'withdrawn'"
                :disabled="readonly"
                @click="open(notice)"
                >编辑</el-button
              ><el-button v-else :disabled="readonly" @click="open(notice, true)"
                >重新发布</el-button
              ><el-button
                v-if="notice.status === 'published'"
                type="warning"
                :disabled="readonly"
                @click="withdraw(notice)"
                >撤回</el-button
              ><el-button
                v-if="notice.status === 'draft'"
                type="danger"
                text
                :disabled="readonly"
                @click="remove(notice)"
                >删除</el-button
              >
            </div>
            <span class="hint" style="display: block; margin-top: 12px"
              >发布 {{ notice.published_at || '—' }} · 修改 {{ notice.updated_at }} · 撤回
              {{ notice.withdrawn_at || '—' }} · 已读 {{ notice.read_count || 0 }} 人 · 修订
              {{ notice.content_revision }}</span
            >
            <p v-if="notice.withdrawn_reason" class="hint">
              撤回原因：{{ notice.withdrawn_reason }}
            </p>
          </template>
        </div>
      </article>
    </div>
    <div v-else-if="loaded || (mode === 'teacher' && !loadError)" class="empty">
      {{ mode === 'teacher' ? '还没有通知。' : '老师还没有发布通知。' }}
    </div>
    <el-dialog
      v-if="mode === 'teacher'"
      v-model="dialog"
      :title="dialogTitle"
      width="min(1180px,96vw)"
      top="3vh"
      class="markdown-dialog"
      destroy-on-close
      :close-on-click-modal="false"
      :before-close="closeEditor"
      :close-on-press-escape="!saving"
      :show-close="!saving"
      ><el-form label-position="top" :disabled="Boolean(saving)"
        ><el-form-item label="标题"><el-input v-model="form.title" /></el-form-item
        ><el-form-item label="内容"
          ><RichTextEditor
            v-if="dialog"
            v-model="form.content"
            :course-id="courseId"
            label="通知内容富文本"
            @busy="imageBusy = $event" /></el-form-item
        ><el-checkbox v-model="form.pinned">置顶显示</el-checkbox></el-form
      ><template #footer
        ><el-button :disabled="Boolean(saving)" @click="closeEditor">取消</el-button
        ><el-button
          v-if="!editingPublished"
          :disabled="readonly || imageBusy || Boolean(saving)"
          :loading="saving === 'draft'"
          @click="save('draft')"
          >保存草稿</el-button
        ><el-button
          type="primary"
          :disabled="readonly || imageBusy || Boolean(saving)"
          :loading="saving === 'published'"
          @click="save('published')"
          >{{ editingPublished ? '保存修改' : '立刻发布' }}</el-button
        ></template
      ></el-dialog
    ><el-dialog
      v-if="mode === 'teacher'"
      v-model="readersDialog"
      title="已读学生"
      width="min(520px,92vw)"
      ><el-table :data="readers"
        ><el-table-column prop="username" label="学号" /><el-table-column
          prop="name"
          label="姓名" /><el-table-column prop="first_read_at" label="首次查看" /><el-table-column
          prop="last_read_at"
          label="最近查看" /><el-table-column
          prop="last_seen_revision"
          label="已读版本" /></el-table
    ></el-dialog>
  </div>
</template>
<style scoped>
.notice-card {
  border: 1px solid var(--color-border);
  border-radius: 14px;
  margin-bottom: 12px;
  background: var(--color-surface);
  transition: box-shadow 0.2s;
}
.notice-card:hover {
  box-shadow: 0 10px 26px var(--color-shadow);
}
.notice-badges {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.notice-card h3 {
  margin: 0;
}
.notice-heading {
  margin: 0;
}
.notice-toggle {
  width: 100%;
  border: 0;
  color: inherit;
  font: inherit;
  text-align: left;
}
.notice-toggle:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -3px;
}
.notice-title {
  flex: 1 1 140px;
  min-width: 0;
  font-size: 18px;
  overflow-wrap: anywhere;
}
.notice-retry {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.notice-content {
  margin: 0;
  white-space: pre-wrap;
  line-height: 1.8;
  color: var(--color-text-secondary);
}
article p :deep(a),
p :deep(a) {
  color: var(--color-primary);
  text-decoration: underline;
  word-break: break-all;
}
article p :deep(a:hover),
p :deep(a:hover) {
  color: var(--color-primary-hover);
}
</style>
