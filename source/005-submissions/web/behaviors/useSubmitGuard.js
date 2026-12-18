import { onMounted, onUnmounted } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'

export function useSubmitGuard({
  submissionUncertain,
  submissionLocked,
  uploadBusy,
  hasUnsavedWork,
  saveDraft,
  persistRecovery,
}) {
  async function canLeave() {
    if (submissionLocked.value || uploadBusy.value) {
      ElMessage.warning('提交正在进行，请等待上传或保存完成。')
      return false
    }
    if (submissionUncertain.value && !persistRecovery?.()) {
      ElMessage.warning('本机无法保留查询编号。请先复制编号，并在当前页面继续查询。')
      return false
    }
    if (!hasUnsavedWork()) return true
    const saved = saveDraft() !== false
    if (submissionUncertain.value && saved) return true
    try {
      await ElMessageBox.confirm(
        saved
          ? '文字草稿会保留；已选文件和预览图离开后需要重新选择。确定离开？'
          : '草稿保存失败。现在离开可能丢失文字、已选文件和预览图。确定离开？',
        '离开提交页面',
        {
          confirmButtonText: saved ? '保留草稿并离开' : '仍然离开',
          cancelButtonText: '继续填写',
          type: 'warning',
        },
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
