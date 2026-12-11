<script setup>
import { computed } from 'vue'
import { useRefresh } from '../../_shared/web/shared/ui/list/useRefresh.js'
import { useAsyncList } from '../../_shared/web/shared/ui/list/useAsyncList.js'
import LoadErrorRetry from '../../_shared/web/shared/ui/list/LoadErrorRetry.vue'
import api from '../../_shared/web/shared/base/api/apiRequest.js'
const {
  data: courses,
  loading,
  loaded,
  loadError,
  load: loadCourses,
} = useAsyncList(async (signal) => (await api.get('/my/courses', { signal })).data)
const activeCourses = computed(() => courses.value.filter((course) => course.status === 'active'))
useRefresh(loadCourses)
</script>
<template>
  <div>
    <div class="page-head">
      <div>
        <h1>我的课程</h1>
        <p>查看进行中的作业与提交记录</p>
      </div>
    </div>
    <LoadErrorRetry v-if="loadError" :message="loadError" @retry="loadCourses" />
    <div v-if="activeCourses.length" class="course-grid">
      <router-link
        v-for="course in activeCourses"
        :key="course.id"
        class="course-card student-course-card"
        :to="`/student/courses/${course.id}`"
        :aria-labelledby="`student-course-name-${course.id}`"
      >
        <div class="course-card-header">
          <span v-if="course.unread_notice_count" class="badge student-course-notice">
            {{ course.unread_notice_count }} 条未读通知
          </span>
          <span v-else class="badge student-course-no-notice">无通知</span>
        </div>
        <div class="course-card-info">
          <h3 :id="`student-course-name-${course.id}`">{{ course.name }}</h3>
          <span v-if="course.semester" class="course-semester">{{ course.semester }}</span>
        </div>
        <div class="meta-row student-course-meta">
          <span>{{ course.assignment_count }} 项进行中作业</span>
          <strong>进入课程 →</strong>
        </div>
      </router-link>
    </div>
    <div v-else-if="loading && !loaded" class="panel empty">正在加载课程…</div>
    <div v-else-if="loaded && courses.length" class="panel empty">
      <h3>暂无进行中的课程</h3>
    </div>
    <div v-else-if="loaded" class="panel empty">
      <h3>还没有加入课程</h3>
      <p>请联系任课老师将你加入课程名单。</p>
    </div>
  </div>
</template>
