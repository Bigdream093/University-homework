<script setup>
import { computed, markRaw, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../shared/base/api/apiRequest.js'
import CourseStuManage from '../../../002-courses/web/members/CourseStuManage.vue'
import CourseAssignmentsPanel from '../../../004-assignments/web/CourseAssignmentsPanel.vue'
import CourseAssignmentForm from '../../../004-assignments/web/CourseAssignmentForm.vue'
import GroupFormation from '../../../003-groups/web/GroupFormation.vue'
import CourseSummary from '../../../007-summary/web/components/CourseSummary.vue'
import CourseNotices from '../../../008-notices/web/CourseNotices.vue'
import CourseMaterials from '../../../009-materials/web/CourseMaterials.vue'
import { useDraggableTabs } from '../shared/ui/interaction/useDraggableTabs.js'
const route = useRoute(),
  router = useRouter()
const course = ref({}),
  students = ref([]),
  assignments = ref([]),
  tab = ref('assignments')
const assignmentEditor = ref(null)
const rosterOpen = ref(false)
function openAssignmentForm(assignment, action) {
  if (temporary.value && !assignment) tab.value = 'assignments'
  assignmentEditor.value?.openForm(assignment, action)
}
function openStudents() {
  if (temporary.value && tab.value !== 'students') rosterOpen.value = true
  else tab.value = 'students'
}
const temporary = computed(() => course.value.course_type === 'temporary')
const tabsRoot = ref(null),
  tabDefs = ref([
    { label: '作业管理', name: 'assignments', component: markRaw(CourseAssignmentsPanel) },
    { label: '成绩汇总', name: 'summary', component: markRaw(CourseSummary) },
    { label: '通知', name: 'notices', component: markRaw(CourseNotices) },
    { label: '学习资料', name: 'materials', component: markRaw(CourseMaterials) },
    { label: '学生名单', name: 'students', component: markRaw(CourseStuManage) },
    { label: '分组', name: 'groups', component: markRaw(GroupFormation) },
  ])
const visibleTabs = computed(() =>
  tabDefs.value.filter(({ name }) => {
    if (name === 'groups') return Boolean(course.value.group_enabled)
    return !temporary.value || ['assignments', 'summary', 'students'].includes(name)
  }),
)
watch(visibleTabs, (tabs) => {
  if (!tabs.some(({ name }) => name === tab.value)) tab.value = 'assignments'
})
useDraggableTabs(tabsRoot, tabDefs, 'teacher-course', visibleTabs)
const closestDueAssignment = computed(() => {
  const dueAssignments = assignments.value.filter(
    (assignment) => assignment.status === 'published' && assignment.deadline,
  )
  if (!dueAssignments.length) return null
  const now = dueAssignments[0].server_now || ''
  const upcoming = dueAssignments.filter((assignment) => !now || assignment.deadline >= now)
  const candidates = upcoming.length ? upcoming : dueAssignments
  return candidates.reduce((closest, assignment) => {
    const isCloser = upcoming.length
      ? assignment.deadline < closest.deadline
      : assignment.deadline > closest.deadline
    return isCloser ? assignment : closest
  })
})
const pendingReviewCount = computed(() =>
  assignments.value.reduce(
    (total, assignment) => total + Number(assignment.pending_review_count || 0),
    0,
  ),
)
function openUnsubmitted() {
  router.push({
    path: `/teacher/assignments/${closestDueAssignment.value.id}`,
    query: { filter: 'unsubmitted' },
  })
}
function openPendingReviews() {
  router.push({ path: '/teacher/reviews', query: { course_id: String(route.params.id) } })
}
let loadSequence = 0
async function loadCourseDetails() {
  const sequence = ++loadSequence,
    courseId = route.params.id
  try {
    const [courseResponse, studentsResponse, assignmentsResponse] = await Promise.all([
      api.get(`/courses/${courseId}`),
      api.get(`/courses/${courseId}/students`),
      api.get(`/courses/${courseId}/assignments`),
    ])
    if (sequence !== loadSequence) return
    course.value = courseResponse.data
    students.value = studentsResponse.data
    assignments.value = assignmentsResponse.data
  } catch (error) {
    if (sequence === loadSequence) ElMessage.error(messageOf(error))
  }
}
onMounted(loadCourseDetails)
watch(
  () => route.params.id,
  () => {
    tab.value = 'assignments'
    rosterOpen.value = false
    loadCourseDetails()
  },
)
</script>
<template>
  <div
    class="teacher-course-manage"
    :class="{ 'data-page': ['summary', 'students', 'groups', 'materials'].includes(tab) }"
  >
    <div class="page-head">
      <div>
        <el-button text @click="router.push('/teacher/courses')">← 返回课程</el-button>
        <h1>
          {{ course.name || '课程详情' }}
          {{ course.status === 'archived' ? '（已归档）' : '' }}
        </h1>
        <p v-if="!temporary">
          {{ course.semester || '未标注学期' }}<span v-if="course.code"> · {{ course.code }}</span>
        </p>
      </div>
      <div>
        <el-button @click="openStudents">学生名单</el-button
        ><el-button
          type="primary"
          :disabled="course.status === 'archived'"
          @click="openAssignmentForm()"
          >{{ temporary ? '新建作业' : '发布新作业' }}</el-button
        >
      </div>
    </div>
    <div class="stat-strip course-stats">
      <button type="button" class="stat" @click="openStudents">
        <b>{{ course.student_count ?? 0 }}</b>
        <span>课程学生</span>
      </button>
      <button v-if="closestDueAssignment" type="button" class="stat" @click="openUnsubmitted">
        <b>
          {{ closestDueAssignment.unsubmitted_count }}
          {{ closestDueAssignment.work_mode === 'group' ? '组' : '人' }}未交
        </b>
        <span>
          {{ closestDueAssignment.title }} · {{ closestDueAssignment.deadline.slice(0, 16) }} 截止
        </span>
      </button>
      <div v-else class="stat">
        <b>—</b>
        <span>暂无待截止作业</span>
      </div>
      <button type="button" class="stat" @click="openPendingReviews">
        <b>{{ pendingReviewCount }}</b>
        <span>未批改</span>
      </button>
    </div>
    <div ref="tabsRoot">
      <el-tabs v-model="tab" class="section-tabs">
        <el-tab-pane
          v-for="def in visibleTabs"
          :key="def.name"
          :label="def.label"
          :name="def.name"
          :lazy="temporary || def.name !== 'students'"
        >
          <component
            :is="def.component"
            v-if="def.name === 'assignments' && tab === def.name"
            mode="teacher"
            :assignments="assignments"
            :course="course"
            @edit="openAssignmentForm"
            @changed="loadCourseDetails"
          />
          <template v-else-if="def.name === 'students'">
            <component
              :is="def.component"
              v-if="!temporary || (tab === def.name && !rosterOpen)"
              :key="`students-${route.params.id}`"
              :visible="tab === def.name"
              :course-id="route.params.id"
              :course="course"
              :students="students"
              @changed="loadCourseDetails"
            />
          </template>
          <div v-else-if="tab === def.name" class="panel">
            <component
              :is="def.component"
              v-if="def.name === 'summary'"
              :key="route.params.id"
              :course-id="route.params.id"
              :course-name="course.name"
              :readonly="course.status === 'archived'"
            />
            <component
              :is="def.component"
              v-else
              v-bind="def.name === 'groups' ? {} : { mode: 'teacher' }"
              :course-id="route.params.id"
              :readonly="course.status === 'archived'"
            />
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
    <template v-if="temporary">
      <el-dialog v-model="rosterOpen" title="学生名单" width="min(900px,94vw)" destroy-on-close>
        <CourseStuManage
          visible
          :course-id="route.params.id"
          :course="course"
          :students="students"
          @changed="loadCourseDetails"
        />
      </el-dialog>
    </template>
    <CourseAssignmentForm
      :key="`assignment-${route.params.id}-${Boolean(course.group_enabled)}`"
      ref="assignmentEditor"
      :course-id="route.params.id"
      :group-enabled="Boolean(course.group_enabled)"
      @changed="loadCourseDetails"
    />
  </div>
</template>

<style scoped>
.course-stats {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.course-stats .stat {
  text-align: left;
  overflow-wrap: anywhere;
}

.course-stats button.stat {
  font: inherit;
  cursor: pointer;
}

.course-stats button.stat:hover {
  border-color: var(--color-primary);
}

.course-stats button.stat:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

@media (max-width: 600px) {
  .course-stats {
    grid-template-columns: 1fr;
  }
}
</style>
