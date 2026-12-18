<script setup>
import { computed, defineAsyncComponent, markRaw, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '../shared/base/api/apiRequest.js'
import {
  pendingAssignment,
  pickReminderAssignment,
  studentAssignmentAction,
  formatRemainingTime,
  getDeadlineState,
} from '../shared/base/time/deadline.js'
import LoadErrorRetry from '../shared/ui/list/LoadErrorRetry.vue'
import { useRefresh } from '../shared/ui/list/useRefresh.js'
import CourseAssignmentsPanel from '../../../004-assignments/web/CourseAssignmentsPanel.vue'
const CourseGroups = defineAsyncComponent(() => import('../../../003-groups/web/CourseGroups.vue'))
const CourseNotices = defineAsyncComponent(
  () => import('../../../008-notices/web/CourseNotices.vue'),
)
const CourseMaterials = defineAsyncComponent(
  () => import('../../../009-materials/web/CourseMaterials.vue'),
)
import { useDraggableTabs } from '../shared/ui/interaction/useDraggableTabs.js'
import { useServerClock } from '../shared/base/time/useServerClock.js'
import { useAsyncList } from '../shared/ui/list/useAsyncList.js'

const route = useRoute()
const router = useRouter()
const course = ref({})
const items = ref([])
const loadedCourseId = ref(null)
const courseId = computed(() => String(route.params.id ?? ''))
const currentCourseReady = computed(() => loadedCourseId.value === courseId.value)
const tab = ref('assignments')
const visitedTabs = ref(new Set(['assignments']))
watch(tab, (name) => visitedTabs.value.add(name))
const tabsRoot = ref(null)
const tabDefs = ref([
  { label: '通知', name: 'notices', component: markRaw(CourseNotices) },
  { label: '作业', name: 'assignments', component: markRaw(CourseAssignmentsPanel) },
  { label: '小组', name: 'groups', component: markRaw(CourseGroups) },
  { label: '学习资料', name: 'materials', component: markRaw(CourseMaterials) },
])
const temporary = computed(() => course.value.course_type === 'temporary')
const visibleTabs = computed(() =>
  (currentCourseReady.value ? tabDefs.value : []).filter(({ name }) => {
    if (name === 'groups') return Boolean(course.value.group_enabled)
    return !temporary.value || name === 'assignments'
  }),
)
watch(visibleTabs, (tabs) => {
  if (!tabs.some(({ name }) => name === tab.value)) tab.value = 'assignments'
})
useDraggableTabs(tabsRoot, tabDefs, 'student-course', visibleTabs)
const unread = ref(0)
const groupActions = ref(0)
const { currentTime, syncServerTime } = useServerClock()
const {
  loading,
  loadError,
  load: loadCourses,
} = useAsyncList(
  async (signal) => {
    const requestedId = courseId.value
    const [courseResponse, assignmentResponse] = await Promise.all([
      api.get(`/courses/${requestedId}`, { signal }),
      api.get(`/courses/${requestedId}/assignments`, { signal }),
    ])
    if (
      !courseResponse.data ||
      typeof courseResponse.data !== 'object' ||
      Array.isArray(courseResponse.data) ||
      !Array.isArray(assignmentResponse.data)
    )
      throw new Error('课程或作业列表的响应格式无效')
    return { courseId: requestedId, course: courseResponse.data, items: assignmentResponse.data }
  },
  {
    onLoaded: (result) => {
      if (result.courseId !== courseId.value) return
      course.value = result.course
      unread.value = result.course.unread_notice_count || 0
      items.value = result.items
      groupActions.value = Number(result.course.pending_group_action_count) || 0
      loadedCourseId.value = result.courseId
      syncServerTime(items.value[0]?.server_now)
    },
  },
)
useRefresh(loadCourses, { minInterval: 12000 })
watch(courseId, () => {
  loadedCourseId.value = null
  course.value = {}
  items.value = []
  unread.value = 0
  groupActions.value = 0
  tab.value = 'assignments'
  visitedTabs.value = new Set(['assignments'])
  loadCourses()
})

function submissionStatus(assignment) {
  if (assignment.not_assigned) return '未安排参与'
  if (
    assignment.status === 'published' &&
    !assignment.submission_status &&
    assignment.work_mode === 'group' &&
    !assignment.can_submit
  )
    return '由组员提交'
  if (
    pendingAssignment(assignment) &&
    !assignment.submission_status &&
    deadlines.value.get(assignment.id)?.kind === 'late'
  )
    return '逾期未交'
  const status = assignment.submission_status
    ? { submitted: '已提交', graded: '已批改', returned: '退回重做' }[assignment.submission_status]
    : '待提交'
  return assignment.status === 'closed' ? `已关闭 · ${status}` : status
}

watch(temporary, (isTemporary) => {
  if (isTemporary) tab.value = 'assignments'
})

const deadlines = computed(
  () =>
    new Map(
      items.value.map((assignment) => [
        assignment.id,
        getDeadlineState(assignment.effective_deadline, currentTime.value),
      ]),
    ),
)
const closestDueAssignment = computed(() => pickReminderAssignment(items.value, currentTime.value))
const closestDueState = computed(() => deadlines.value.get(closestDueAssignment.value?.id))
const reminderTime = computed(() => formatRemainingTime(closestDueState.value))
const reminderAction = computed(() =>
  closestDueAssignment.value
    ? studentAssignmentAction(closestDueAssignment.value, closestDueState.value?.kind)
    : '',
)
const reminderDeadline = computed(() => {
  const value = closestDueAssignment.value?.effective_deadline || ''
  return value.length === 19 && value.endsWith(':00') ? value.slice(0, 16) : value
})
function openSubmissionPage(assignmentId) {
  if (currentCourseReady.value) router.push(`/student/assignments/${assignmentId}`)
}
function setUnreadCount(count) {
  unread.value = course.value.status === 'active' ? Number(count) || 0 : 0
}
function setGroupActionCount(count, sourceCourseId) {
  if (
    currentCourseReady.value &&
    String(sourceCourseId) === courseId.value &&
    course.value.status === 'active'
  )
    groupActions.value = Number(count) || 0
}
function tabLabel(def) {
  const count =
    def.name === 'notices' ? unread.value : def.name === 'groups' ? groupActions.value : 0
  return count ? def.label + '（' + count + '）' : def.label
}
</script>

<template>
  <div :class="{ 'data-page': tab === 'materials' }">
    <div class="page-head">
      <div>
        <el-button text @click="router.push('/student/courses')">← 我的课程</el-button>
        <h1>
          {{ course.name || '课程作业' }}
          {{ course.status === 'archived' ? '（已归档）' : '' }}
        </h1>
        <p v-if="currentCourseReady && course.semester">{{ course.semester }}</p>
      </div>
    </div>

    <LoadErrorRetry v-if="loadError" :message="loadError" @retry="loadCourses" />
    <div v-if="loading && !currentCourseReady" class="panel empty">正在加载课程作业…</div>

    <section
      v-if="currentCourseReady && !loadError"
      class="deadline-reminder"
      aria-label="作业截止提醒"
    >
      <template v-if="closestDueAssignment">
        <div>
          <p class="reminder-label">最近待交作业</p>
          <h2 class="reminder-title">{{ closestDueAssignment.title }}</h2>
          <p class="reminder-status">{{ submissionStatus(closestDueAssignment) }}</p>
        </div>
        <div>
          <p class="reminder-label">截止时间</p>
          <time
            v-if="closestDueAssignment.effective_deadline"
            class="reminder-date"
            :datetime="closestDueAssignment.effective_deadline.replace(' ', 'T') + '+08:00'"
            >{{ reminderDeadline }}</time
          >
          <span v-else>不限时间</span>
        </div>
        <div class="reminder-actions">
          <span v-if="reminderTime" class="badge" :class="closestDueState?.kind">{{
            reminderTime
          }}</span>
          <el-button type="primary" @click="openSubmissionPage(closestDueAssignment.id)"
            >{{ reminderAction }} →</el-button
          >
        </div>
      </template>
      <p v-else class="reminder-label">
        {{
          items.some(pendingAssignment)
            ? '暂无即将截止的作业，请查看下方待交任务'
            : '当前没有待交作业'
        }}
      </p>
    </section>

    <div v-show="currentCourseReady" ref="tabsRoot">
      <el-tabs v-model="tab" class="section-tabs">
        <el-tab-pane
          v-for="def in visibleTabs"
          :key="def.name"
          :label="tabLabel(def)"
          :name="def.name"
          lazy
        >
          <div v-if="def.name === 'notices' && visitedTabs.has('notices')" class="panel">
            <component
              :is="def.component"
              mode="student"
              :active="tab === 'notices'"
              :key="`notices-${route.params.id}`"
              :course-id="route.params.id"
              @unread-count="setUnreadCount"
            />
          </div>
          <component
            :is="def.component"
            v-else-if="def.name === 'assignments'"
            mode="student"
            :key="route.params.id"
            :assignments="items"
            :nearest-id="closestDueAssignment?.id"
            :course="course"
            :loaded="currentCourseReady"
            :submission-status="submissionStatus"
            :deadlines="deadlines"
            @open-assignment="openSubmissionPage"
          />
          <component
            :is="def.component"
            v-else-if="def.name === 'groups' && visitedTabs.has('groups')"
            :active="tab === 'groups'"
            @changed="loadCourses"
            @pending-count="setGroupActionCount"
            :key="route.params.id"
            :course-id="route.params.id"
            :readonly="course.status === 'archived'"
          />
          <div v-else-if="def.name === 'materials' && visitedTabs.has('materials')" class="panel">
            <component
              :is="def.component"
              mode="student"
              :key="`materials-${route.params.id}`"
              :course-id="route.params.id"
              :active="tab === 'materials'"
            />
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<style scoped>
.deadline-reminder {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr) auto;
  align-items: center;
  gap: 28px;
  margin-bottom: 28px;
  padding: 26px 30px;
  border: 1px solid var(--color-border);
  border-radius: 18px;
  background: var(--color-surface);
  box-shadow: 0 10px 30px var(--color-shadow);
}
.reminder-label {
  margin: 0 0 10px;
  color: var(--color-text-muted);
  font-size: 14px;
}
.reminder-title {
  margin: 0;
  font-size: 24px;
  overflow-wrap: anywhere;
}
.reminder-status {
  margin: 9px 0 0;
  color: var(--color-text-muted);
  font-size: 13px;
}
.reminder-date {
  color: var(--color-primary);
  font-size: 22px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  letter-spacing: -0.6px;
}
.reminder-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 13px;
}
.reminder-actions .badge {
  padding: 7px 12px;
  font-size: 14px;
  font-weight: 400;
}
.reminder-actions .badge.warning {
  color: var(--color-warning-fg);
  background: var(--color-warning-bg);
}
.reminder-actions .badge.late {
  color: var(--color-danger-fg);
  background: var(--color-danger-bg);
}
@media (max-width: 800px) {
  .deadline-reminder {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
    padding: 24px;
  }
  .reminder-date {
    font-size: clamp(18px, 5vw, 22px);
  }
  .reminder-actions {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}
</style>
