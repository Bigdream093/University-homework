<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { newRequestId, intentSignature } from '../../_shared/web/shared/files/upload/useUpload.js'
import api, { messageOf } from '../../_shared/web/shared/base/api/apiRequest.js'
import { isDialogDismissal } from '../../_shared/web/shared/ui/interaction/dialog.js'
import LoadErrorRetry from '../../_shared/web/shared/ui/list/LoadErrorRetry.vue'
import { useAsyncList } from '../../_shared/web/shared/ui/list/useAsyncList.js'
const currentYear = String(new Date().getFullYear()),
  terms = ['春季', '秋季']
const coursePurpose = { regular: '日常教学', temporary: '作业发布' }
function semesterFields() {
  return { semesterYear: currentYear, semesterTerm: '' }
}
function semesterText(source) {
  return `${String(source.semesterYear || '').trim()} ${source.semesterTerm || ''}`.trim()
}
function validSemester(source) {
  if (!/^\d{4}$/.test(String(source.semesterYear || '').trim())) {
    ElMessage.warning('请填写 4 位年份')
    return false
  }
  if (!terms.includes(source.semesterTerm)) {
    ElMessage.warning('请选择春季或秋季')
    return false
  }
  return true
}
const status = ref('active'),
  archiveSearch = ref(''),
  expandedGroups = ref(new Set()),
  foldedSearchGroups = ref(new Set()),
  copyDialog = ref(false),
  copyForm = ref({}),
  copyKey = ref(''),
  copySignature = ref(''),
  copyLoading = ref(false)
function openCopy(source) {
  copyForm.value = { source_id: source?.id, name: source?.name || '', ...semesterFields() }
  copySignature.value = ''
  copyKey.value = newRequestId()
  copyDialog.value = true
}
function pickSourceCourse(id) {
  copyForm.value.name = copySources.value.find((course) => course.id === id)?.name || ''
}
async function copy() {
  if (copyLoading.value) return
  if (!copyForm.value.source_id) return ElMessage.warning('请选择往期课程')
  if (!copyForm.value.name.trim()) return ElMessage.warning('请填写课程名称')
  if (!validSemester(copyForm.value)) return
  const payload = {
    source_id: copyForm.value.source_id,
    name: copyForm.value.name,
    semester: semesterText(copyForm.value),
  }
  const signature = intentSignature(payload)
  if (copySignature.value !== signature) {
    copySignature.value = signature
    copyKey.value = newRequestId()
  }
  copyLoading.value = true
  try {
    const { data } = await api.post('/courses/' + payload.source_id + '/copy', payload, {
      timeout: 0,
      headers: { 'Idempotency-Key': copyKey.value },
    })
    copyDialog.value = false
    status.value = 'active'
    ElMessage.success(data.message)
    await load()
  } catch (error) {
    ElMessage.error(messageOf(error))
  } finally {
    copyLoading.value = false
  }
}
async function archive(course) {
  try {
    await ElMessageBox.confirm(
      course.status === 'active'
        ? '归档后停止提交，取消待审批延期和定时排期。确认归档？'
        : '确认恢复课程？',
      courseLabel(course),
    )
    await api.post('/courses/' + course.id + (course.status === 'active' ? '/archive' : '/restore'))
    await load()
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  }
}
const {
  data: courses,
  loading: listLoading,
  loadError,
  load,
} = useAsyncList(async (signal) => (await api.get('/courses', { signal })).data)
const dialog = ref(false),
  loading = ref(false),
  router = useRouter(),
  form = reactive({})
const visibleCourses = computed(() =>
  courses.value.filter((course) => course.status === status.value),
)
function semesterRank(semester) {
  const match = semester?.trim().match(/^(\d{4})\s*(春季|秋季)$/)
  if (!match) return semester?.trim() ? 0 : -1
  return Number(match[1]) * 2 + Number(match[2] === '秋季')
}

const archivedCourses = computed(() =>
  courses.value
    .filter((course) => course.status === 'archived')
    .sort(
      (a, b) =>
        semesterRank(b.semester) - semesterRank(a.semester) ||
        (b.created_at || '').localeCompare(a.created_at || '') ||
        b.id - a.id,
    ),
)
const copySources = computed(() =>
  archivedCourses.value.filter((course) => course.course_type !== 'temporary'),
)
const archiveKeyword = computed(() => archiveSearch.value.trim().toLocaleLowerCase())
const archiveGroups = computed(() => {
  const groups = new Map()
  for (const course of archivedCourses.value) {
    const name = course.name.trim()
    if (!name.toLocaleLowerCase().includes(archiveKeyword.value)) continue
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(course)
  }
  return Array.from(groups, ([name, editions]) => ({ name, editions }))
})
watch(archiveKeyword, () => foldedSearchGroups.value.clear())

function isGroupOpen(name) {
  return archiveKeyword.value ? !foldedSearchGroups.value.has(name) : expandedGroups.value.has(name)
}

function toggleArchived(name) {
  const groups = archiveKeyword.value ? foldedSearchGroups.value : expandedGroups.value
  if (groups.has(name)) groups.delete(name)
  else groups.add(name)
}

function editionLabel(course, editions) {
  const semester = course.semester?.trim() || '未标注学期'
  const duplicate = editions.some(
    (other) =>
      other.id !== course.id &&
      other.name.trim() === course.name.trim() &&
      (other.semester?.trim() || '未标注学期') === semester,
  )
  if (!duplicate) return semester
  const duplicateCode = editions.some(
    (other) =>
      other.id !== course.id &&
      other.name.trim() === course.name.trim() &&
      (other.semester?.trim() || '未标注学期') === semester &&
      other.code === course.code,
  )
  return [semester, course.code, !course.code || duplicateCode ? `#${course.id}` : '']
    .filter(Boolean)
    .join(' · ')
}
function courseLabel(course) {
  return [course.name, course.semester || '未标注学期', course.code, '#' + course.id]
    .filter(Boolean)
    .join(' · ')
}
const editingId = ref(null)
const legacySemester = ref('')
function openEdit(course) {
  const match = course.semester?.trim().match(/^(\d{4})\s*(春季|秋季)$/)
  editingId.value = course.id
  legacySemester.value = match ? '' : course.semester || '未标注学期'
  Object.assign(form, {
    course_type: course.course_type ?? 'regular',
    group_enabled: Boolean(course.group_enabled),
    name: course.name,
    code: course.code || '',
    semesterYear: match?.[1] || '',
    semesterTerm: match?.[2] || '',
  })
  dialog.value = true
}
function openCourseForm() {
  editingId.value = null
  legacySemester.value = ''
  Object.assign(form, {
    course_type: 'regular',
    group_enabled: false,
    name: '',
    code: '',
    ...semesterFields(),
  })
  dialog.value = true
}
async function saveCourse() {
  if (loading.value) return
  if (!form.name.trim()) return ElMessage.warning('请填写课程名称')
  const keepSemester = legacySemester.value && !form.semesterYear && !form.semesterTerm
  if (!keepSemester && !validSemester(form)) return
  loading.value = true
  try {
    const isTemporary = form.course_type === 'temporary'
    const payload = {
      name: form.name.trim(),
      group_enabled: form.group_enabled,
      code: form.code.trim(),
      ...(!keepSemester ? { semester: semesterText(form) } : {}),
      ...(editingId.value || isTemporary ? { course_type: form.course_type } : {}),
    }
    if (editingId.value) {
      const current = courses.value.find((item) => item.id === editingId.value)
      if (current?.group_enabled && !form.group_enabled) {
        await ElMessageBox.confirm(
          '关闭后，学生将看不到「小组」。已有分组名单、作业记录和成绩都会保留。确定关闭吗？',
          '关闭分组作业',
          { confirmButtonText: '关闭并保存', cancelButtonText: '取消', type: 'warning' },
        )
      }
      const { data } = await api.put('/courses/' + editingId.value, payload)
      if (current)
        Object.assign(current, {
          name: data.name,
          code: data.code,
          semester: data.semester,
          course_type: data.course_type,
          group_enabled: data.group_enabled,
        })
      dialog.value = false
      ElMessage.success('课程已更新')
      return
    }
    const { data } = await api.post('/courses', payload)
    ElMessage.success('课程已创建')
    dialog.value = false
    status.value = 'active'
    if (isTemporary) await router.push(`/teacher/courses/${data.id}`)
    else await load()
  } catch (error) {
    if (isDialogDismissal(error)) return
    ElMessage.error(messageOf(error))
    if (
      editingId.value &&
      (error.response?.status === 404 ||
        (error.response?.status === 409 && messageOf(error).includes('已归档')))
    ) {
      dialog.value = false
      await load()
    }
  } finally {
    loading.value = false
  }
}
async function remove(course) {
  try {
    await ElMessageBox.confirm(
      `确认删除“${courseLabel(course)}”？相关作业与提交记录也会删除。`,
      '删除课程',
      { type: 'warning' },
    )
    await api.delete(`/courses/${course.id}`)
    ElMessage.success('已删除')
    await load()
  } catch (error) {
    if (!isDialogDismissal(error)) ElMessage.error(messageOf(error))
  }
}
onMounted(load)
</script>
<template>
  <div>
    <div class="page-head">
      <div>
        <h1>课程管理</h1>
      </div>
      <div class="course-create-actions">
        <el-button :disabled="!copySources.length" size="large" @click="openCopy()">
          从往期课程新建
        </el-button>
        <el-button type="primary" size="large" @click="openCourseForm"> 新建课程 </el-button>
      </div>
    </div>
    <el-radio-group v-model="status" style="margin-bottom: 20px"
      ><el-radio-button value="active">进行中</el-radio-button
      ><el-radio-button value="archived">往期课程</el-radio-button></el-radio-group
    >
    <LoadErrorRetry v-if="loadError" class="panel empty" :message="loadError" @retry="load" />
    <div v-if="listLoading && !courses.length" class="panel empty">正在加载课程…</div>
    <div v-else-if="status === 'archived' && archivedCourses.length" v-loading="listLoading">
      <el-input
        v-model="archiveSearch"
        class="archive-search"
        aria-label="搜索往期课程"
        placeholder="搜索课程名称"
        clearable
      />
      <div v-if="archiveGroups.length" class="archive-groups">
        <section v-for="group in archiveGroups" :key="group.name" class="archive-group">
          <button
            type="button"
            class="archive-group-toggle"
            :aria-expanded="isGroupOpen(group.name)"
            @click="toggleArchived(group.name)"
          >
            <span class="archive-group-arrow" aria-hidden="true">›</span>
            <strong>{{ group.name }}</strong>
            <span class="archive-group-meta">
              {{ group.editions.length }} 期 · 最近
              {{ group.editions[0].semester || '未标注学期' }}
            </span>
          </button>
          <ul v-if="isGroupOpen(group.name)" class="archive-editions">
            <li v-for="course in group.editions" :key="course.id" class="archive-edition">
              <span>{{ editionLabel(course, group.editions) }}</span>
              <div class="archive-edition-actions">
                <router-link
                  :to="`/teacher/courses/${course.id}`"
                  :aria-label="`进入课程 ${group.name} ${editionLabel(course, group.editions)}`"
                  >进入课程</router-link
                >
                <el-button v-if="course.course_type !== 'temporary'" text @click="openCopy(course)">
                  从这期新建
                </el-button>
                <el-button text @click="archive(course)">恢复</el-button>
              </div>
            </li>
          </ul>
        </section>
      </div>
      <div v-else class="panel empty">没有匹配的往期课程。</div>
    </div>
    <div
      v-else-if="status === 'active' && visibleCourses.length"
      v-loading="listLoading"
      class="course-grid"
    >
      <article
        v-for="course in visibleCourses"
        :key="course.id"
        class="course-card teacher-course-card"
      >
        <div class="course-card-header">
          <div class="course-labels">
            <span class="badge">{{
              coursePurpose[course.course_type] || coursePurpose.regular
            }}</span>
          </div>
          <div class="course-card-actions">
            <el-button text @click="openEdit(course)">编辑</el-button>
            <el-button text @click="archive(course)">归档</el-button>
            <el-button text type="danger" @click="remove(course)">删除课程</el-button>
          </div>
        </div>
        <div class="course-card-info">
          <h3>
            <router-link :to="`/teacher/courses/${course.id}`" class="teacher-course-link">
              {{ course.name }}
            </router-link>
          </h3>
          <span class="course-semester">{{
            [course.semester || '未标注学期', course.code].filter(Boolean).join(' · ')
          }}</span>
        </div>
        <div class="course-summary">
          <div class="course-summary-item">
            <b>{{ course.student_count }}</b>
            <span>学生</span>
          </div>
          <div
            class="course-summary-item"
            :title="course.latest_assignment_title || '暂无待截止作业'"
          >
            <b>{{ course.latest_assignment_id ? course.latest_unsubmitted_count : '—' }}</b>
            <span>未交数</span>
          </div>
          <router-link
            class="course-summary-item pending-review-link"
            :to="{ path: '/teacher/reviews', query: { course_id: String(course.id) } }"
          >
            <b>{{ course.pending_review_count || 0 }}</b>
            <span>未批改</span>
          </router-link>
        </div>
      </article>
    </div>
    <div v-else-if="courses.length" class="panel empty">
      <h3>{{ status === 'archived' ? '还没有往期课程' : '没有进行中的课程' }}</h3>
    </div>
    <div v-else-if="!listLoading && !loadError" class="panel empty">
      <h3>还没有课程</h3>
      <p>创建第一门课程，然后导入学生名单。</p>
    </div>
    <el-dialog
      v-model="dialog"
      :title="editingId ? '编辑课程' : '新建课程'"
      :close-on-click-modal="!loading"
      :close-on-press-escape="!loading"
      :show-close="!loading"
      width="min(520px,92vw)"
      ><el-form label-position="top" :disabled="loading"
        ><div class="course-option-row">
          <el-form-item label="是否启用分组作业">
            <el-radio-group v-model="form.group_enabled" aria-label="是否启用分组作业">
              <el-radio-button :value="true">是</el-radio-button>
              <el-radio-button :value="false">否</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="课程用途">
            <el-radio-group v-model="form.course_type" aria-label="课程用途">
              <el-radio-button v-for="(label, type) in coursePurpose" :key="type" :value="type">
                {{ label }}
              </el-radio-button>
            </el-radio-group>
          </el-form-item>
        </div>
        <el-form-item label="课程名称"
          ><el-input
            v-model="form.name"
            maxlength="200"
            placeholder="例如：城乡规划设计（一）" /></el-form-item
        ><el-form-item label="学期">
          <div v-if="legacySemester" class="legacy-semester">
            原学期为「{{ legacySemester }}」，两项留空可保留原值。
          </div>
          <div class="semester-fields">
            <div class="semester-year">
              <el-input
                v-model="form.semesterYear"
                maxlength="4"
                inputmode="numeric"
                placeholder="年份，如 2026"
              />
            </div>
            <div class="semester-term">
              <el-select
                v-model="form.semesterTerm"
                :clearable="!!legacySemester"
                placeholder="选择春季或秋季"
              >
                <el-option v-for="term in terms" :key="term" :label="term" :value="term" />
              </el-select>
            </div>
          </div> </el-form-item
        ><el-form-item label="课程代码（选填）"
          ><el-input v-model="form.code" maxlength="100" placeholder="例如：URP301"
        /></el-form-item> </el-form
      ><template #footer
        ><el-button :disabled="loading" @click="dialog = false">取消</el-button
        ><el-button type="primary" :loading="loading" @click="saveCourse">{{
          editingId ? '保存修改' : '创建课程'
        }}</el-button></template
      ></el-dialog
    ><el-dialog v-model="copyDialog" title="从往期课程新建" width="min(520px,94vw)">
      <el-form label-position="top">
        <el-form-item label="来源课程">
          <el-select
            v-model="copyForm.source_id"
            placeholder="请选择课程"
            @change="pickSourceCourse"
          >
            <el-option
              v-for="course in copySources"
              :key="course.id"
              :label="course.name + ' · ' + editionLabel(course, copySources)"
              :value="course.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="新课程名称"><el-input v-model="copyForm.name" /></el-form-item>
        <el-form-item label="新学期">
          <div class="semester-fields">
            <div class="semester-year">
              <el-input
                v-model="copyForm.semesterYear"
                maxlength="4"
                inputmode="numeric"
                placeholder="年份，如 2026"
              />
            </div>
            <div class="semester-term">
              <el-select v-model="copyForm.semesterTerm" placeholder="选择春季或秋季">
                <el-option v-for="term in terms" :key="term" :label="term" :value="term" />
              </el-select>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <p>
        沿用原课分组设置，带入资料和作业草稿。原课未启用分组时只带入个人作业。新课需重新导入名单、分组并设置截止时间。
      </p>
      <template #footer
        ><el-button type="primary" :loading="copyLoading" @click="copy">{{
          copySignature ? '重试创建' : '创建课程'
        }}</el-button></template
      ></el-dialog
    >
  </div>
</template>

<style scoped>
.archive-search {
  max-width: 340px;
  margin-bottom: 18px;
}

.archive-groups {
  display: grid;
  gap: 12px;
}

.archive-group {
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
}

.archive-group-toggle,
.archive-edition,
.archive-edition-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.archive-group-toggle {
  width: 100%;
  padding: 16px 20px;
  border: 0;
  border-radius: inherit;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.archive-group-toggle:hover {
  background: var(--color-surface-subtle);
}

.archive-group-toggle:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.archive-group-arrow {
  font-size: 22px;
  line-height: 1;
}

.archive-group-toggle[aria-expanded='true'] .archive-group-arrow {
  transform: rotate(90deg);
}

.archive-group-toggle strong {
  overflow-wrap: anywhere;
}

.archive-group-meta {
  margin-left: auto;
  color: var(--color-text-secondary);
  font-size: 14px;
  text-align: right;
  flex-shrink: 0;
}

.archive-editions {
  margin: 0;
  padding: 0;
  list-style: none;
}

.archive-edition {
  flex-wrap: wrap;
  justify-content: space-between;
  padding: 10px 20px 10px 40px;
  border-top: 1px solid var(--color-border);
}

.archive-edition-actions {
  flex-wrap: wrap;
}

.archive-edition-actions a {
  color: var(--color-primary);
  font-size: 14px;
}

.archive-edition-actions :deep(.el-button) {
  margin-left: 0;
}

@media (max-width: 600px) {
  .archive-group-toggle {
    flex-wrap: wrap;
  }

  .archive-group-meta {
    margin-left: 16px;
    text-align: left;
  }
}

.course-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.course-create-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.course-option-row {
  display: flex;
  flex-wrap: wrap;
  column-gap: 24px;
}

.legacy-semester {
  width: 100%;
  overflow-wrap: anywhere;
  font-size: 13px;
}
.semester-fields {
  display: flex;
  gap: 8px;
  width: 100%;
}

.semester-year {
  flex: 1 1 40%;
  min-width: 0;
}

.semester-term {
  flex: 1 1 60%;
  min-width: 0;
}

.course-create-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}
</style>
