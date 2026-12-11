import { onMounted, onUnmounted } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'

export function useSubmitGuard({
  submissionUncertain,
  submissionLocked,
  uploadBusy,
  hasUnsavedWork,
  saveDraft,
}) {
  async function canLeave() {
    if (submissionUncertain.value) {
      ElMessage.warning('请先查询提交结果，确认服务器是否已保存。')
      return false
    }
    if (submissionLocked.value || uploadBusy.value) {
      ElMessage.warning('提交正在进行，请等待上传或保存完成。')
      return false
    }
    if (!hasUnsavedWork()) return true
    saveDraft()
    try {
      await ElMessageBox.confirm(
        '文字草稿会保留；已选文件和预览图离开后需要重新选择。确定离开？',
        '离开提交页面',
        { confirmButtonText: '保留草稿并离开', cancelButtonText: '继续填写', type: 'warning' },
      )
      return true
    } catch {
      return false
    }
  }

  function guardUnload(event) {
    if (!hasUnsavedWork() && !submissionLocked.value && !submissionUncertain.value) return
    saveDraft()
    event.preventDefault()
    event.returnValue = ''
  }

  onBeforeRouteLeave(canLeave)
  onBeforeRouteUpdate((to, from) => (to.params.id === from.params.id ? true : canLeave()))
  onMounted(() => window.addEventListener('beforeunload', guardUnload))
  onUnmounted(() => window.removeEventListener('beforeunload', guardUnload))

  return { canLeave, guardUnload }
}
