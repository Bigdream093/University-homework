<script setup>
import { computed, markRaw, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '../shared/base/api/apiRequest.js'
import {
  pickReminderAssignment,
  formatRemainingTime,
  getDeadlineState,
} from '../shared/base/time/deadline.js'
import LoadErrorRetry from '../shared/ui/list/LoadErrorRetry.vue'
import { useRefresh } from '../shared/ui/list/useRefresh.js'
import CourseAssignmentsPanel from '../../../004-assignments/web/CourseAssignmentsPanel.vue'
import CourseGroups from '../../../003-groups/web/CourseGroups.vue'
import CourseNotices from '../../../008-notices/web/CourseNotices.vue'
import CourseMaterials from '../../../009-materials/web/CourseMaterials.vue'
import { useDraggableTabs } from '../shared/ui/interaction/useDraggableTabs.js'
import { useServerClock } from '../shared/base/time/useServerClock.js'
import { useAsyncList } from '../shared/ui/list/useAsyncList.js'

const route = useRoute()
const router = useRouter()
const course = ref({})
const items = ref([])
const tab = ref('assignments')
const tabsRoot = ref(null)
const tabDefs = ref([
  { label: '通知', name: 'notices', component: markRaw(CourseNotices) },
  { label: '作业', name: 'assignments', component: markRaw(CourseAssignmentsPanel) },
  { label: '小组', name: 'groups', component: markRaw(CourseGroups) },
  { label: '学习资料', name: 'materials', component: markRaw(CourseMaterials) },
])
const temporary = computed(() => course.value.course_type === 'temporary')
const visibleTabs = computed(() =>
  temporary.value
    ? tabDefs.value.filter((def) => ['assignments', 'groups'].includes(def.name))
    : tabDefs.value,
)
useDraggableTabs(tabsRoot, tabDefs, 'student-course', visibleTabs)
const unread = ref(0)
const { currentTime, syncServerTime } = useServerClock()
const {
  loading,
  loaded,
  loadError,
  load: loadCourses,
} = useAsyncList(
  async (signal) => {
    const courseId = route.params.id
    const [courseResponse, assignmentResponse] = await Promise.all([
      api.get(`/courses/${courseId}`, { signal }),
      api.get(`/courses/${courseId}/assignments`, { signal }),
    ])
    if (
      !courseResponse.data ||
      typeof courseResponse.data !== 'object' ||
      Array.isArray(courseResponse.data) ||
      !Array.isArray(assignmentResponse.data)
    )
      throw new Error('课程或作业列表的响应格式无效')
    return { course: courseResponse.data, items: assignmentResponse.data }
  },
  {
    onLoaded: (result) => {
      course.value = result.course
      unread.value = result.course.unread_notice_count || 0
      items.value = result.items
      syncServerTime(items.value[0]?.server_now)
    },
  },
)
useRefresh(loadCourses)
watch(
  () => route.params.id,
  () => loadCourses(),
)

function submissionStatus(assignment) {
  if (assignment.not_assigned) return '未安排参与'
  const status = assignment.submission_status
    ? { submitted: '待批改', graded: '已批改', returned: '退回重做' }[assignment.submission_status]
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
const reminderDeadline = computed(() => {
  const value = closestDueAssignment.value?.effective_deadline || ''
  return value.length === 19 && value.endsWith(':00') ? value.slice(0, 16) : value
})
function openSubmissionPage(assignmentId) {
  router.push(`/student/assignments/${assignmentId}`)
}
function setUnreadCount(count) {
  unread.value = course.value.status === 'active' ? Number(count) || 0 : 0
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <el-button text @click="router.push('/student/courses')">← 我的课程</el-button>
        <h1>
          {{ course.name || '课程作业' }}
          {{ course.status === 'archived' ? '（已归档）' : '' }}
        </h1>
        <p v-if="loaded && course.semester">{{ course.semester }}</p>
      </div>
    </div>

    <LoadErrorRetry v-if="loadError" :message="loadError" @retry="loadCourses" />
    <div v-if="loading && !loaded" class="panel empty">正在加载课程作业…</div>

    <section v-if="loaded && !loadError" class="deadline-reminder" aria-label="作业截止提醒">
      <template v-if="closestDueAssignment">
        <div>
          <p class="reminder-label">
            {{
              ['submitted', 'graded'].includes(closestDueAssignment.submission_status)
                ? '最近截止作业'
                : '最近待交作业'
            }}
          </p>
          <h2 class="reminder-title">{{ closestDueAssignment.title }}</h2>
          <p class="reminder-status">{{ submissionStatus(closestDueAssignment) }}</p>
        </div>
        <div>
          <p class="reminder-label">截止时间</p>
          <time
            class="reminder-date"
            :datetime="closestDueAssignment.effective_deadline.replace(' ', 'T') + '+08:00'"
            >{{ reminderDeadline }}</time
          >
        </div>
        <div class="reminder-actions">
          <span class="badge" :class="closestDueState?.kind">{{ reminderTime }}</span>
          <el-button type="primary" @click="openSubmissionPage(closestDueAssignment.id)"
            >查看作业 →</el-button
          >
        </div>
      </template>
      <p v-else class="reminder-label">暂无截止时间</p>
    </section>

    <div ref="tabsRoot">
      <el-tabs
        v-model="tab"
        class="section-tabs"
        :class="{ 'student-materials-active': tab === 'materials' }"
      >
        <el-tab-pane
          v-for="def in visibleTabs"
          :key="def.name"
          :label="def.name === 'notices' && unread ? def.label + '（' + unread + '）' : def.label"
          :name="def.name"
          lazy
        >
          <div v-if="def.name === 'notices'" class="panel">
            <component
              :is="def.component"
              v-if="tab === 'notices'"
              mode="student"
              :key="`notices-${route.params.id}`"
              :course-id="route.params.id"
              @unread-count="setUnreadCount"
            />
          </div>
          <component
            :is="def.component"
            v-else-if="def.name === 'assignments'"
            mode="student"
            :assignments="items"
            :course="course"
            :loaded="loaded"
            :submission-status="submissionStatus"
            :deadlines="deadlines"
            @open-assignment="openSubmissionPage"
          />
          <component
            :is="def.component"
            v-else-if="def.name === 'groups' && tab === 'groups'"
            :key="route.params.id"
            :course-id="route.params.id"
            :readonly="course.status === 'archived'"
          />
          <div v-else-if="def.name === 'materials'" class="panel student-materials-panel">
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
:global(.student-materials-panel) {
  position: relative;
  left: 50%;
  width: min(1800px, calc(100vw - 32px));
  max-width: none;
  transform: translateX(-50%);
}
:global(.section-tabs.student-materials-active .el-tabs__content) {
  overflow: visible;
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
  :global(.student-materials-panel) {
    width: calc(100vw - 24px);
    padding: 12px;
  }
}
</style>
