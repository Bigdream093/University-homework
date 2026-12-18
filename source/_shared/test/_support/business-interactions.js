import test from 'node:test'

import assert from 'node:assert/strict'

import { effectScope, reactive, ref } from 'vue'

import api from '../../web/shared/base/api/apiRequest.js'

import { useGradeSettings } from '../../../007-summary/web/behaviors/useGradeSettings.js'

import { previewGradeSettings } from '../../server/shared/business/gradeRules.js'

import { useSummaryWorkspace } from '../../../007-summary/web/behaviors/useSummaryWorkspace.js'

import {
  serializeRequiredQuestions,
  serializeRequiredAnswers,
} from '../../server/shared/business/submissions/requiredAnswers.js'

import {
  mountView,
  nodes,
  textOf,
  button,
  click,
  input,
  settle,
  waitFor,
} from '../../../_app/test/web/helpers/view-harness.js'

const failure = (message, status = 500) =>
  Object.assign(new Error(message), { response: { status, data: { message } } })

const assignment = (extra) => ({
  id: 1,
  course_id: 1,
  title: '设计作业',
  course_name: '设计课',
  type: 'document',
  max_file_mb: 250,
  required_answer: '回答问题',
  status: 'published',
  course_status: 'active',
  total_score: 100,
  allow_resubmit_count: 1,
  submission_mode: 'overwrite',
  ...extra,
})

async function student({
  a = {},
  context = {},
  saved = null,
  policy = {},
  run = async () => ({ receipt_no: 'R-1', submit_count: 1 }),
  confirm,
  dependencies = {},
} = {}) {
  const calls = []
  const upload = {
    busy: ref(false),
    phase: ref('idle'),
    canPause: ref(false),
    canCancel: ref(false),
    percent: ref(0),
    state: ref(''),
    pending: ref(false),
    loaded: ref(0),
    total: ref(null),
    start: async (args) => {
      calls.push(args)
      return run(args)
    },
  }
  const view = await mountView('source/005-submissions/web/StudentSubmit.vue', {
    confirm,
    dependencies: {
      'useChunkUpload.js': { useChunkUpload: () => upload },
      ...dependencies,
    },
    handler: async (config) => {
      if (config.url.endsWith('/student-page'))
        return {
          assignment: assignment(a),
          context: { can_submit: true, ...context },
          submission: saved,
        }
      if (config.url.endsWith('/submission-policy'))
        return {
          server_now: '2026-10-16 12:00:00',
          effective_deadline: context.effective_deadline || null,
          is_late: false,
          can_submit: context.can_submit !== false,
          ...policy,
        }
      throw Error('Unexpected request ' + config.url)
    },
  })
  return { ...view, calls, upload }
}

const row = (extra) => ({
  id: 10,
  username: 's1',
  name: '学生甲',
  status: 'submitted',
  submit_count: 1,
  api_base: '/submissions/10',
  content: '答案',
  score: null,
  previews: [],
  ...extra,
})

async function grading({ archived = false, reject = false, countsTowardGrade = true } = {}) {
  let record = row(),
    rejectSave = reject
  const view = await mountView('source/006-grading/web/AssignmentSubmissions.vue', {
    route: { params: { id: '1' }, query: { filter: 'submitted' } },
    handler: async (config, body) => {
      if (config.url === '/assignments/1')
        return assignment({
          course_status: archived ? 'archived' : 'active',
          counts_toward_grade: Number(countsTowardGrade),
        })
      if (config.url.endsWith('/submissions')) {
        const params = config.params || {}
        const matchesKeyword =
          !params.keyword || `${record.name} ${record.username}`.includes(params.keyword)
        const matchesStatus = !params.status || record.status === params.status
        return {
          rows: matchesKeyword && matchesStatus ? [structuredClone(record)] : [],
          total: matchesKeyword && matchesStatus ? 1 : 0,
          page: 1,
          page_size: 50,
          counts: {},
          stats: {},
        }
      }
      if (config.method === 'post' && /\/(grade|batch-return)$/.test(config.url)) {
        if (rejectSave) throw failure('保存失败')
        record = {
          ...record,
          ...(config.url.endsWith('/batch-return')
            ? { returned_reason: body.returned_reason }
            : { score: body.score, comment: body.comment }),
          status: config.url.endsWith('/batch-return') ? 'returned' : 'graded',
        }
        if (config.url.endsWith('/grade')) return { id: record.id, success: true }
        return {
          results: [{ id: record.id, kind: 'individual', success: true, message: 'ok' }],
          success_count: 1,
          failure_count: 0,
        }
      }
      throw Error('Unexpected ' + config.url)
    },
  })
  return {
    ...view,
    recover: () => {
      rejectSave = false
    },
  }
}

function summaryData() {
  return {
    config: { daily_ratio: 40, final_ratio: 60, grade_absent_mode: 'zero' },
    assignments: [
      {
        id: 1,
        title: '平时',
        total_score: 100,
        grade_weight: 40,
        status: 'published',
        is_final: 0,
      },
      { id: 2, title: '期末', total_score: 100, grade_weight: 0, status: 'published', is_final: 1 },
    ],
    students: [
      {
        id: 2,
        name: '学生甲',
        username: 's1',
        status: 'active',
        cells: {
          1: row({ status: 'graded', score: 80, grade_version: 3 }),
          2: row({ id: 11, api_base: '/submissions/11', status: 'graded', score: 90 }),
        },
      },
    ],
  }
}

async function summary({
  confirm,
  pending = false,
  readonly = false,
  reject = false,
  beforeSave,
  failRefresh = false,
  nativeDownloads,
} = {}) {
  const data = summaryData()
  let saved = false
  if (pending) data.students[0].scores = { total_score: null, daily_provisional: true }
  return mountView('source/007-summary/web/components/CourseSummary.vue', {
    props: { courseId: 1, courseName: '设计课', readonly },
    nativeDownloads,
    confirm,
    handler: async (config, body) => {
      if (config.url.endsWith('/summary')) {
        if (saved && failRefresh) throw failure('刷新测试失败')
        return structuredClone(data)
      }
      if (/\/courses\/1\/students\/2\/submissions$/.test(config.url))
        return Object.values(data.students[0].cells).map((cell) => structuredClone(cell))
      if (config.url.endsWith('/grade-config')) {
        if (reject) throw failure('配置保存失败')
        if (beforeSave) await beforeSave(body)
        data.config = body
        saved = true
        for (const weight of body.weights)
          data.assignments.find((a) => a.id === weight.assignment_id).grade_weight =
            weight.grade_weight
        return { config: data.config }
      }
      if (config.url.endsWith('/downloads/ticket'))
        return { url: '/api/download-files/test-ticket' }
      if (config.url.endsWith('/grade')) {
        if (reject) throw failure('评分保存失败')
        return { id: 10, success: true }
      }
      throw Error('Unexpected ' + config.url)
    },
  })
}

async function openSummaryWorkspace(view) {
  const action = nodes(view.root, 'el-button').find(
    (node) => node.props.class === 'grade-entry' && /^\d+\.\d$/.test(textOf(node).trim()),
  )
  assert.ok(action, '成绩单元应直接点击分数')
  await click(action)
  await waitFor(() => nodes(view.root, 'el-dialog').length === 1, '批改工作区打开')
}

export {
  test,
  assert,
  effectScope,
  reactive,
  ref,
  api,
  useGradeSettings,
  previewGradeSettings,
  useSummaryWorkspace,
  serializeRequiredQuestions,
  serializeRequiredAnswers,
  mountView,
  nodes,
  textOf,
  button,
  click,
  input,
  settle,
  waitFor,
  failure,
  assignment,
  student,
  row,
  grading,
  summaryData,
  summary,
  openSummaryWorkspace,
}
