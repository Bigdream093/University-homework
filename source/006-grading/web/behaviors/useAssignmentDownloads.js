import { buildFileDownload } from '../../../_shared/web/shared/business/submissions/fileDownload.js'
import { useDownload } from '../../../_shared/web/shared/files/download/useDownload.js'

export function useAssignmentDownloads(route, assignment) {
  const downloadTask = useDownload()
  async function downloadFile(row, file) {
    await downloadTask.start(buildFileDownload(row, file))
  }

  async function downloadAssignmentZip() {
    await downloadTask.start({
      endpoint: `/api/assignments/${route.params.id}/package`,
      ticket: { kind: 'assignment-package', id: Number(route.params.id) },
      fileName: `${assignment.value.title}-全部作业.zip`,
    })
  }

  return { downloadTask, downloadFile, downloadAssignmentZip }
}
