<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '../../_shared/web/shared/base/api/apiRequest.js'
import { useAsyncList } from '../../_shared/web/shared/ui/list/useAsyncList.js'
import LoadErrorRetry from '../../_shared/web/shared/ui/list/LoadErrorRetry.vue'
import { createDebouncedTask } from '../../_shared/web/shared/ui/interaction/debounce.js'

const route = useRoute(),
  router = useRouter()
const keyword = ref(''),
  page = ref(1),
  pageSize = ref(50)
let searchPending = false
const searchTask = createDebouncedTask(250)
const {
  data: result,
  loading,
  loadError,
  load,
  cancel,
} = useAsyncList(
  async (signal) => {
    return (
      await api.get('/teacher/pending-reviews', {
        params: {
          page: page.value,
          page_size: pageSize.value,
          course_id: route.query?.course_id || undefined,
          keyword: keyword.value.trim() || undefined,
        },
        signal,
      })
    ).data
  },
  { initialData: { rows: [], total: 0 } },
)
const rows = computed(() => result.value.rows || [])
const total = computed(() => Number(result.value.total || 0))

function goToReview(row) {
  router.push({
    path: `/teacher/assignments/${row.assignment_id}`,
    query: {
      filter: 'submitted',
      keyword: row.kind === 'group' ? row.name : row.username,
      review: String(row.id),
      review_kind: row.kind,
    },
  })
}

watch(
  [() => route.query?.course_id, keyword, page, pageSize],
  ([course, search, , size], [oldCourse, oldSearch, , oldSize]) => {
    searchPending ||= search !== oldSearch
    if (page.value !== 1 && (course !== oldCourse || search !== oldSearch || size !== oldSize)) {
      page.value = 1
      return
    }
    const refresh = () => {
      searchPending = false
      load()
    }
    if (searchPending) searchTask.schedule(refresh)
    else {
      searchTask.cancel()
      nextTick(refresh)
    }
  },
  { flush: 'sync' },
)
onUnmounted(() => {
  searchTask.cancel()
  cancel()
})
onMounted(load)
</script>

<template>
  <div class="data-page">
    <div class="page-head">
      <div>
        <el-button text @click="router.push('/teacher/courses')">← 返回课程</el-button>
        <h1>待批改收件箱</h1>
        <p>按提交时间排列，点击一条记录可直接打开评分。</p>
      </div>
      <el-input v-model="keyword" clearable placeholder="搜索课程、作业、姓名或学号" />
    </div>
    <LoadErrorRetry v-if="loadError" :message="loadError" @retry="load" />
    <div class="panel" v-loading="loading">
      <el-table :data="rows" stripe border>
        <el-table-column prop="course_name" label="课程" min-width="125" show-overflow-tooltip />
        <el-table-column
          prop="assignment_title"
          label="作业"
          min-width="150"
          show-overflow-tooltip
        />
        <el-table-column label="学生 / 小组" min-width="180">
          <template #default="{ row }">
            <b>{{ row.name }}</b>
            <span v-if="row.kind !== 'group'" class="hint"> {{ row.username }}</span>
            <div v-else-if="row.members" class="hint">{{ row.members }}</div>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" min-width="155">
          <template #default="{ row }">
            {{ row.submitted_at || '—' }}
            <span v-if="row.is_late" class="late">迟交</span>
          </template>
        </el-table-column>
        <el-table-column prop="file_name" label="提交内容" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">{{ row.file_name || '在线作答' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="goToReview(row)">去批改</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="!loading && !total" class="empty">当前没有待批改作业。</div>
      <el-pagination
        v-if="total"
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :page-sizes="[25, 50, 100]"
        :total="total"
        background
        layout="total, sizes, prev, pager, next, jumper"
        style="justify-content: flex-end; margin-top: 14px"
      />
    </div>
  </div>
</template>
