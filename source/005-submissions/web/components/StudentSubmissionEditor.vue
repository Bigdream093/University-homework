<script setup>
import { computed } from 'vue'
import { clientPolicy } from '../../../_shared/web/shared/base/api/apiRequest.js'
import FileDropZone from '../../../_shared/web/shared/files/upload/FileDropZone.vue'
import PreviewImagePicker from '../../../_shared/web/shared/files/upload/PreviewImagePicker.vue'

const props = defineProps({
  draftStatus: { type: String, default: '' },
  assignment: { type: Object, required: true },
  submission: { type: Object, default: null },
  questions: { type: Array, default: () => [] },
  answers: { type: Object, default: () => ({}) },
  file: { type: Object, default: null },
  previews: { type: Array, default: () => [] },
  requirePreview: { type: Boolean, default: false },
  previewMax: { type: Number, default: 3 },
  constraints: {
    type: Object,
    default: () => ({
      accept: null,
      allowedExtensions: [],
      extensionLabel: '',
      fileSizeLabel: '',
    }),
  },
  checklist: { type: Array, default: () => [] },
  checklistComplete: { type: Boolean, default: true },
  submissionState: { type: Object, required: true },
  submissionStateTitle: { type: String, default: '' },
  submissionLocked: { type: Boolean, default: false },
  submissionUncertain: { type: Boolean, default: false },
  canSubmit: { type: Boolean, default: false },
  submissionBlockReason: { type: String, default: '' },
  upload: {
    type: Object,
    default: () => ({
      state: '',
      percent: 0,
      total: 0,
      busy: false,
      canPause: false,
      canCancel: false,
      loaded: 0,
      phase: '',
    }),
  },
  loading: { type: Boolean, default: false },
  confirming: { type: Boolean, default: false },
  deadlineView: { type: Object, required: true },
})

const incomplete = computed(() => props.checklist.filter((item) => !item.ok))

const emit = defineEmits([
  'update:file',
  'update:previews',
  'set-answer',
  'cancel-edit',
  'submit',
  'copy-reference',
  'defer-recovery',
  'review-recovery',
  'refresh-conflict',
  'pause-upload',
  'cancel-upload',
  'restart-upload',
])
</script>

<template>
  <div v-if="submission" class="edit-heading">
    <div>
      <h3>
        {{ submission.status === 'returned' ? '修改并重新提交' : '修改提交' }}
      </h3>
      <p class="hint">
        答案已带入。请重新选择源文件。
        <template v-if="requirePreview">请重新选择本次预览图。</template>
      </p>
    </div>
    <el-button
      :disabled="submissionLocked || upload.busy || submissionUncertain"
      @click="emit('cancel-edit')"
    >
      取消修改
    </el-button>
  </div>
  <h3 v-else>提交作业</h3>
  <p v-if="!canSubmit" class="hint">{{ submissionBlockReason }}</p>
  <p v-if="draftStatus" class="hint" role="status">
    {{ draftStatus === 'failed' ? '文字草稿保存失败。请先复制文字备份。' : '文字草稿已保存到本机' }}
  </p>
  <div v-if="questions.length" class="required-answers">
    <article v-for="(question, index) in questions" :key="question.id" class="required-answer-item">
      <div class="readonly-question">
        <h4>必答题目 {{ index + 1 }}</h4>
        <p class="question-title">{{ question.title }}</p>
      </div>
      <label :for="'required-answer-' + question.id">第 {{ index + 1 }} 题答案</label>
      <el-input
        :id="'required-answer-' + question.id"
        :model-value="answers[question.id] || ''"
        :disabled="submissionLocked || submissionUncertain || !canSubmit"
        type="textarea"
        :rows="4"
        :maxlength="question.maxChars ?? clientPolicy.requiredAnswerMaxChars"
        show-word-limit
        :placeholder="question.guidance || '请按题目要求规范作答'"
        :aria-label="`第${index + 1}题答案`"
        @update:model-value="emit('set-answer', question.id, $event)"
      />
    </article>
  </div>
  <template v-if="assignment">
    <p class="hint" style="margin: 0 0 6px">
      <b class="upload-field-title"
        >{{ assignment.required_answer ? '②' : '①' }} 作业源文件 <small>必选</small></b
      >请选择完整的作业文件，供老师下载和批改。
    </p>
    <FileDropZone
      :model-value="file"
      :disabled="submissionLocked || submissionUncertain || !canSubmit"
      :accept="constraints.accept"
      :max-bytes="constraints.maxBytes"
      placeholder="选择作业源文件"
      @update:model-value="emit('update:file', $event)"
    >
      <span v-if="constraints.allowedExtensions.length" class="upload-dropzone__tag">
        允许格式：{{ constraints.extensionLabel }}
      </span>
      <span class="upload-dropzone__tag">单文件不超过 {{ constraints.fileSizeLabel }}</span>
      <span v-if="!constraints.allowedExtensions.length" class="upload-dropzone__note">
        支持文档、图片、视频、设计源文件和压缩包
      </span>
      <span class="upload-dropzone__note">
        无需手动改名，提交后系统将自动命名为{{
          assignment.work_mode === 'group'
            ? '第1组.组名.扩展名（未命名：第1组.扩展名）'
            : '姓名_学号.扩展名'
        }}
      </span>
    </FileDropZone>
    <template v-if="requirePreview">
      <p class="hint" style="margin: 16px 0 6px">
        <b class="upload-field-title"
          >{{ assignment.required_answer ? '③' : '②' }} 作业预览图 <small>必选</small></b
        >请添加展示作业成果的图片，老师会按排列顺序查看和评分。
      </p>
      <PreviewImagePicker
        :model-value="previews"
        :max="previewMax"
        :disabled="submissionLocked || submissionUncertain || !canSubmit"
        @update:model-value="emit('update:previews', $event)"
      />
    </template>
  </template>

  <section
    v-if="checklist.length"
    class="submit-checklist"
    :class="{ 'is-complete': checklistComplete }"
    aria-label="提交检查"
  >
    <b>提交检查</b>
    <p v-if="checklistComplete" class="hint">✓ 已满足提交要求</p>
    <ul v-else>
      <li v-for="(item, index) in incomplete" :key="index" class="is-pending">
        <span aria-hidden="true">×</span>
        {{ item.text }}
      </li>
    </ul>
  </section>

  <el-alert
    v-if="submissionState.kind !== 'idle'"
    :title="submissionStateTitle"
    :type="submissionState.kind === 'uncertain' ? 'warning' : 'error'"
    show-icon
    :closable="false"
    style="margin-top: 14px"
  >
    <p style="margin: 0 0 8px">原因分类：{{ submissionState.category }}</p>
    <p style="margin: 0 0 8px">{{ submissionState.message }}</p>
    <p v-if="submissionState.kind === 'uncertain'" style="margin: 0 0 8px">
      服务器可能已经保存。可以查询原回执，或先返回课程、稍后确认；不会重新上传。
    </p>
    <div v-if="submissionState.reference" class="hint" style="margin: 0 0 8px">
      问题编号：<code>{{ submissionState.reference }}</code>
      <el-button link type="primary" @click="emit('copy-reference')">复制编号</el-button>
    </div>
    <el-button
      v-if="submissionState.kind === 'conflict'"
      size="small"
      type="primary"
      @click="emit('refresh-conflict')"
      >获取最新状态</el-button
    >
    <el-button
      v-else
      size="small"
      type="primary"
      :disabled="submissionLocked"
      @click="emit('submit')"
    >
      {{ submissionState.kind === 'uncertain' ? '查询服务器结果' : '按当前内容重试' }}
    </el-button>
    <el-button
      v-if="submissionUncertain && submissionState.canReview"
      size="small"
      :disabled="submissionLocked"
      @click="emit('review-recovery')"
      >核对提交记录</el-button
    >
    <el-button
      v-if="submissionUncertain"
      size="small"
      :disabled="submissionLocked"
      @click="emit('defer-recovery')"
      >稍后确认，返回课程</el-button
    >
  </el-alert>

  <div v-if="upload.state" style="margin: 14px 0 4px">
    <el-progress :percentage="upload.percent" :indeterminate="!upload.total && upload.busy" />
    <p class="hint" style="margin: 6px 0 0">
      已传 {{ (upload.loaded / 1024 / 1024).toFixed(1) }} MB /
      {{ upload.total ? (upload.total / 1024 / 1024).toFixed(1) + ' MB' : '总大小待确认' }}
      <span v-if="upload.estimate"> · {{ upload.estimate }}</span>
    </p>
    <p role="status" class="transfer-status" :class="upload.canRestart ? 'failed' : upload.phase">
      {{ upload.state }}
    </p>
    <el-button
      v-if="upload.canPause"
      size="small"
      style="margin-top: 8px"
      @click="emit('pause-upload')"
      >暂停</el-button
    >
    <el-button
      v-if="upload.canRestart"
      :disabled="submissionLocked || !canSubmit || !checklistComplete"
      size="small"
      style="margin-top: 8px"
      @click="emit('restart-upload')"
      >重新上传</el-button
    >
    <el-button
      v-if="upload.canCancel"
      size="small"
      type="danger"
      plain
      style="margin-top: 8px"
      @click="emit('cancel-upload')"
      >取消上传</el-button
    >
  </div>
  <p
    v-if="
      file &&
      checklistComplete &&
      !submissionLocked &&
      canSubmit &&
      submissionState.kind === 'idle' &&
      ['idle', 'cancelled'].includes(upload.phase)
    "
    class="hint"
    style="margin: 12px 0 0"
  >
    文件已选择，尚未提交。请点击下方按钮提交，收到回执才算完成。
  </p>
  <div class="submit-footer">
    <el-button
      :type="submissionState.kind !== 'idle' ? 'default' : 'primary'"
      size="large"
      style="width: 100%; margin-top: 16px"
      :loading="loading || confirming"
      :disabled="
        submissionLocked || submissionState.kind !== 'idle' || !canSubmit || !checklistComplete
      "
      @click="emit('submit')"
    >
      {{
        submissionState.kind !== 'idle'
          ? '请按上方提示处理'
          : upload.phase === 'paused'
            ? '继续上传'
            : ['failed', 'uncertain'].includes(upload.phase)
              ? '查询 / 重试'
              : submission
                ? submission.status === 'returned'
                  ? '确认重新提交'
                  : deadlineView.kind === 'late'
                    ? '确认修改并迟交'
                    : '确认提交修改'
                : deadlineView.kind === 'late'
                  ? '仍要迟交'
                  : '确认提交'
      }}
    </el-button>
  </div>
</template>

<style scoped>
.submit-footer {
  position: sticky;
  bottom: 0;
  z-index: 1;
  padding-bottom: 10px;
  background: var(--color-surface, white);
}
.submit-checklist {
  margin-top: 14px;
  border: 1px solid var(--color-warning-border);
  border-radius: 10px;
  padding: 10px 14px;
  background: var(--color-warning-bg);
  color: var(--color-warning-fg);
}
.submit-checklist.is-complete {
  border-color: var(--color-success-border);
  background: var(--color-success-bg);
  color: var(--color-success-fg);
}
.submit-checklist ul {
  display: grid;
  gap: 6px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}
.submit-checklist li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  line-height: 1.5;
}
.submit-checklist li > span {
  width: 1.2em;
  flex: none;
  font-weight: 700;
  text-align: center;
}
.submit-checklist li.is-ok {
  color: var(--color-success-fg);
}
.submit-checklist li.is-pending {
  color: var(--color-warning-fg);
}
.edit-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}
.edit-heading h3 {
  margin: 0 0 5px;
}
.edit-heading p {
  margin: 0;
}
.required-answer-item {
  margin-bottom: 18px;
}
.readonly-question {
  padding: 12px 14px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface-subtle);
}
.readonly-question h4 {
  margin: 0 0 8px;
}
.question-title {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0;
  font-weight: 400;
  line-height: 1.7;
}
.required-answer-item label {
  display: block;
  margin: 10px 0 6px;
  font-weight: 600;
}
@media (max-height: 640px) {
  .submit-footer {
    padding-bottom: 4px;
  }
  .required-answer-item :deep(textarea) {
    scroll-margin-bottom: 90px;
  }
  .edit-heading {
    gap: 8px;
    flex-wrap: wrap;
  }
}
</style>
