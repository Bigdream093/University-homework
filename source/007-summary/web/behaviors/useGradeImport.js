import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import api, { messageOf } from '../../../_shared/web/shared/base/api/apiRequest.js'

export function useGradeImport(props) {
  const downloadingTemplate = ref(false)
  const endpoint = (courseId) => `/courses/${courseId}/summary`
  async function downloadTemplate() {
    if (!props.courseId || props.readonly || downloadingTemplate.value) return
    const courseId = props.courseId
    const name = `${props.courseName || '课程'}-成绩导入模板.xlsx`
    downloadingTemplate.value = true
    const pending = ElMessage.info({ message: '正在生成成绩导入模板…', duration: 0 })
    try {
      const { data } = await api.get(`${endpoint(courseId)}/import-template`, {
        responseType: 'blob',
      })
      if (props.courseId !== courseId || props.readonly) return
      if (!data?.size || /json|text\/html/i.test(data.type)) {
        throw new Error('未收到有效的 Excel 文件，请刷新后重试')
      }
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      document.body.appendChild(link)
      try {
        link.click()
        ElMessage.success(`已发起下载：${name}`)
      } finally {
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
      }
    } catch (error) {
      const body = error.response?.data
      const reason =
        body instanceof Blob
          ? await body
              .text()
              .then(JSON.parse)
              .then((result) => result?.message)
              .catch(() => '')
          : ''
      if (props.courseId === courseId && !props.readonly) {
        ElMessage.error(`模板下载失败：${reason || messageOf(error)}`)
      }
    } finally {
      pending.close()
      downloadingTemplate.value = false
    }
  }
  return { downloadTemplate, downloadingTemplate, endpoint }
}
