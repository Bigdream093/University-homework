<script setup>
import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import LoadErrorRetry from '../../shared/ui/list/LoadErrorRetry.vue'
import { useAsyncList } from '../../shared/ui/list/useAsyncList.js'
import { useRefresh } from '../../shared/ui/list/useRefresh.js'
import { useCollapse } from '../../shared/ui/interaction/useCollapse.js'
import api, { messageOf } from '../../shared/base/api/apiRequest.js'
import RichTextEditor from '../../shared/ui/content/RichTextEditor.vue'
import RichTextContent from '../../shared/ui/content/RichTextContent.vue'
import { editableRichText } from '../../shared/ui/content/richText.js'
import { isDialogDismissal } from '../../shared/ui/interaction/dialog.js'
const imageBusy = ref(false)
const saving = ref(false)
const originalStatus = ref('draft'),
  historyDialog = ref(false),
  revisionDetail = ref(null)
const noticeCard = useCollapse()
// 折叠态一行摘要：草稿/定时/撤回各显示关键时间，已发布显示发布时间。
function brief(notice) {
  return notice.status === 'draft'
    ? '未发布'
    : notice.status === 'scheduled'
      ? `定时 ${notice.scheduled_at || '—'}`
      : notice.status === 'withdrawn'
        ? `撤回于 ${notice.withdrawn_at || '—'}`
        : `发布于 ${notice.published_at || notice.created_at}`
}
async function showHistory(notice) {
  try {
    revisionDetail.value = (await api.get('/notices/' + notice.id)).data
    historyDialog.value = true
  } catch (error) {
    ElMessage.error(messageOf(error))
  }
}
const props = defineProps({
  courseId: { type: [String, Number], required: true },
  mode: {
    type: String,
    default: 'teacher',
    validator: (mode) => ['teacher', 'student'].includes(mode),
  },
  readonly: Boolean,
})
const dialog = ref(false),
  readersDialog = ref(false),
  readers = ref([]),
  editId = ref(null),
  form = ref({ title: '', content: '', pinned: false, status: 'draft', scheduled_at: '' })
const emit = defineEmits(['unread-count'])
// 学生列表接口只返回 160 字摘要，展开时按需拉取完整正文。
const details = ref({})
// 序号按通知 ID 管理，过期响应不会覆盖当前通知状态。
const readSequences = new Map()
const detailRequests = new Map()
const detailFetchedAt = new Map()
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
  async (signal) => (await api.get(`/courses/${props.courseId}/notices`, { signal })).data,
  {
    onLoaded(data) {
      if (props.mode !== 'student') return
      details.value = Object.fromEntries(
        data.flatMap((notice) =>
          details.value[notice.id]?.content_revision === notice.content_revision
            ? [[notice.id, details.value[notice.id]]]
            : [],
        ),
      )
      for (const id of detailFetchedAt.keys()) if (!details.value[id]) detailFetchedAt.delete(id)
      emitUnreadCount(data)
    },
  },
)

async function noticeDetail(notice) {
  const cached = details.value[notice.id]
  if (
    cached?.content_revision === notice.content_revision &&
    Date.now() - (detailFetchedAt.get(notice.id) || 0) < 15_000
  )
    return cached
  if (detailRequests.has(notice.id)) return detailRequests.get(notice.id)
  const request = api.get(`/notices/${notice.id}`).then(({ data }) => {
    details.value = { ...details.value, [notice.id]: data }
    detailFetchedAt.set(notice.id, Date.now())
    return data
  })
  detailRequests.set(notice.id, request)
  try {
    return await request
  } finally {
    if (detailRequests.get(notice.id) === request) detailRequests.delete(notice.id)
  }
}
// 点击折叠卡片展开正文；首次展开未读通知时记为已读。
async function toggle(notice) {
  const opening = !noticeCard.isOpen(notice.id)
  noticeCard.toggle(notice.id)
  if (!opening || props.mode !== 'student') return
  const sequence = nextSequence(notice.id)
  try {
    const detail = await noticeDetail(notice)
    if (sequence !== readSequences.get(notice.id)) return
    if (detail.status !== 'published' || detail.content_revision !== notice.content_revision) {
      await load()
      return
    }
    if (notice.is_read && !notice.is_updated) return
    await api.post(`/notices/${notice.id}/read`, { revision: detail.content_revision })
    if (sequence !== readSequences.get(notice.id)) return
    notices.value = notices.value.map((item) =>
      item.id === notice.id ? { ...item, is_read: true, is_updated: false } : item,
    )
    emitUnreadCount()
  } catch (error) {
    if (sequence === readSequences.get(notice.id)) ElMessage.error(messageOf(error))
  }
}
function open(notice) {
  originalStatus.value = notice?.status || 'draft'
  editId.value = notice?.id || null
  form.value = notice
    ? {
        title: notice.title,
        content: editableRichText(notice.content, notice.content_format),
        pinned: Boolean(notice.pinned),
        status:
          notice.status === 'scheduled'
            ? 'scheduled'
            : notice.status === 'published'
              ? 'published'
              : 'draft',
        scheduled_at: notice.scheduled_at || '',
      }
    : { title: '', content: '', pinned: false, status: 'draft', scheduled_at: '' }
  dialog.value = true
}
async function save() {
  if (saving.value) return
  if (imageBusy.value) return ElMessage.warning('请先完成图片上传')
  form.value.content_format = 'html'
  if (!form.value.title.trim()) return ElMessage.warning('请填写通知标题')
  saving.value = true
  try {
    if (editId.value) await api.put(`/notices/${editId.value}`, form.value)
    else await api.post(`/courses/${props.courseId}/notices`, form.value)
    dialog.value = false
    ElMessage.success('通知已保存')
    load()
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    saving.value = false
  }
}
async function withdraw(notice) {
  try {
    const { value } = await ElMessageBox.prompt(
      '撤回后学生只能看到撤回提示，历史保留。可填写撤回原因：',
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
useRefresh(load)
</script>
<template>
  <div>
    <div v-if="mode === 'teacher'" class="toolbar">
      <el-button type="primary" color="var(--green)" :disabled="readonly" @click="open()"
        >发布通知</el-button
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
        <div class="card-head" @click="toggle(notice)">
          <div v-if="mode === 'student'" class="notice-badges">
            <span v-if="notice.pinned" class="badge" style="background: #e6a23c">置顶</span>
            <span v-if="notice.status === 'published' && !notice.is_read" class="badge">未读</span>
            <span v-if="notice.is_updated" class="badge" style="background: #409eff">已更新</span>
            <span
              v-if="notice.status === 'withdrawn'"
              class="badge"
              style="background: #c0c4cc; color: #fff"
              >已撤回</span
            >
          </div>

          <template v-else>
            <span class="badge">{{
              { draft: '草稿', scheduled: '定时发布', published: '已发布', withdrawn: '已撤回' }[
                notice.status
              ]
            }}</span
            ><span v-if="notice.pinned" class="badge" style="background: #e6a23c">置顶</span>
          </template>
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
        <div v-if="noticeCard.isOpen(notice.id)" class="card-body">
          <template v-if="mode === 'student'">
            <el-alert
              v-if="notice.status === 'withdrawn'"
              title="该通知已被教师撤回"
              type="warning"
              :description="`撤回时间：${notice.withdrawn_at}`"
              show-icon
              :closable="false"
              style="margin-bottom: 12px"
            />
            <RichTextContent
              v-else-if="details[notice.id]"
              :content="details[notice.id].content"
              :format="details[notice.id].content_format"
            />
            <p v-else class="notice-content" style="margin: 0">{{ notice.content_preview }}</p>
          </template>
          <template v-else>
            <RichTextContent :content="notice.content" :format="notice.content_format" />
            <div class="assignment-actions">
              <el-button @click="showHistory(notice)">历史</el-button
              ><el-button @click="showReaders(notice)">已读名单</el-button
              ><el-button
                v-if="notice.status !== 'withdrawn'"
                :disabled="readonly"
                @click="open(notice)"
                >编辑</el-button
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
              >计划 {{ notice.scheduled_at || '—' }} · 实际发布 {{ notice.published_at || '—' }} ·
              修改 {{ notice.updated_at }} · 撤回 {{ notice.withdrawn_at || '—' }} · 已读
              {{ notice.read_count || 0 }} 人 · 修订 {{ notice.content_revision }}</span
            >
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
      :title="editId ? '编辑通知' : '发布通知'"
      width="min(1180px,96vw)"
      top="3vh"
      class="markdown-dialog"
      destroy-on-close
      :close-on-click-modal="false"
      :close-on-press-escape="!imageBusy && !saving"
      :show-close="!imageBusy && !saving"
      ><el-form label-position="top"
        ><el-form-item label="标题"><el-input v-model="form.title" /></el-form-item
        ><el-form-item label="内容"
          ><RichTextEditor
            v-if="dialog"
            v-model="form.content"
            :course-id="courseId"
            label="通知内容富文本"
            @busy="imageBusy = $event" /></el-form-item
        ><el-form-item v-if="originalStatus !== 'published'" label="发布方式"
          ><el-radio-group v-model="form.status"
            ><el-radio value="draft">草稿</el-radio><el-radio value="published">立即发布</el-radio
            ><el-radio value="scheduled">定时发布</el-radio></el-radio-group
          ></el-form-item
        ><el-form-item v-if="form.status === 'scheduled'" label="发布时间"
          ><el-date-picker
            v-model="form.scheduled_at"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss" /></el-form-item
        ><el-checkbox v-model="form.pinned">置顶显示</el-checkbox></el-form
      ><template #footer
        ><el-button :disabled="imageBusy || saving" @click="dialog = false">取消</el-button
        ><el-button
          type="primary"
          color="var(--green)"
          :disabled="imageBusy || saving"
          :loading="saving"
          @click="save"
          >保存</el-button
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
          label="已读版本" /></el-table></el-dialog
    ><el-dialog
      v-if="mode === 'teacher'"
      v-model="historyDialog"
      title="通知历史"
      width="min(760px,94vw)"
      ><template v-if="revisionDetail"
        ><p>
          首次发布：{{ revisionDetail.published_at || '未发布' }} · 撤回：{{
            revisionDetail.withdrawn_at || '—'
          }}
        </p>
        <p v-if="revisionDetail.withdrawn_reason">
          撤回原因：{{ revisionDetail.withdrawn_reason }}
        </p>
        <article
          v-for="revision in revisionDetail.revisions"
          :key="revision.revision"
          class="assignment-card"
        >
          <b>版本{{ revision.revision }} · {{ revision.changed_at }} · {{ revision.title }}</b>
          <RichTextContent
            :content="revision.content"
            :format="revision.content_format"
          /></article></template
    ></el-dialog>
  </div>
</template>
<style scoped>
.notice-card {
  border: 1px solid var(--line);
  border-radius: 14px;
  margin-bottom: 12px;
  background: #fff;
  transition: box-shadow 0.2s;
}
.notice-card:hover {
  box-shadow: 0 10px 26px rgba(25, 83, 73, 0.1);
}
.notice-badges {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.notice-card h3 {
  margin: 0;
}
.notice-content {
  white-space: pre-wrap;
  line-height: 1.8;
  color: #566e69;
}
article p :deep(a),
p :deep(a) {
  color: var(--green);
  text-decoration: underline;
  word-break: break-all;
}
article p :deep(a:hover),
p :deep(a:hover) {
  color: var(--green2);
}
</style>
