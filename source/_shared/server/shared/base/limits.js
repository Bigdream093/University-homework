import { editorImagePattern } from './content.js'
// 服务端统一维护输入约束；浏览器只通过 client-policy 接口获取公开参数。
export const PREVIEW_MAX_BYTES = 20 * 1024 * 1024
export const IMAGE_MAX_PIXELS = 80_000_000
export const PREVIEW_EXTENSIONS = ['jpg', 'jpeg', 'png']
export const CHUNK_BYTES = 8 * 1024 * 1024
export const EDITOR_IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const EDITOR_IMAGE_MAX_PIXELS = 40_000_000
export const DEFAULT_ASSIGNMENT_FILE_MAX_MB = 200
export const ASSIGNMENT_FILE_SIZE_OPTIONS_MB = [
  10,
  20,
  50,
  100,
  DEFAULT_ASSIGNMENT_FILE_MAX_MB,
  500,
  1024,
]

export const LIMITS = {
  courseName: 200,
  courseCode: 100,
  courseSemester: 40,
  groupName: 100,
  noticeTitle: 200,
  materialTitle: 200,
  materialDescription: 20000,
  assignmentTitle: 200,
  assignmentSummary: 160,
  requiredAnswer: 20000,
  comment: 10000,
  reason: 2000,
  richText: 50000,
  plainText: 20000,
  defaultPageSize: 50,
  maxPageSize: 200,
  batchItems: 200,
}

// 带兜底的正整数收敛：非法输入回退fallback，超出max 截断到max。
// 与 idValue 的区别是本页用于查询参数（可容忍缺失），而 idValue 用于路径参数（必须报错）。
export function boundedInt(value, fallback, max) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? Math.min(number, max) : fallback
}

export const DEFAULT_REQUIRED_ANSWER_MAX_CHARS = 5000
export const clientPolicy = {
  defaultAssignmentFileMaxMb: DEFAULT_ASSIGNMENT_FILE_MAX_MB,
  assignmentFileSizeOptionsMb: ASSIGNMENT_FILE_SIZE_OPTIONS_MB,
  previewMaxBytes: PREVIEW_MAX_BYTES,
  previewExtensions: PREVIEW_EXTENSIONS,
  chunkBytes: CHUNK_BYTES,
  editorImageMaxBytes: EDITOR_IMAGE_MAX_BYTES,
  editorImagePattern: editorImagePattern.source,
  requiredAnswerMaxChars: DEFAULT_REQUIRED_ANSWER_MAX_CHARS,
  limits: LIMITS,
}
