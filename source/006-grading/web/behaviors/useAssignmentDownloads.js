import { buildFileDownload } from '../../../_shared/web/shared/business/submissions/fileDownload.js'
import { useDownload } from '../../../_shared/web/shared/files/download/useDownload.js'

export function useAssignmentDownloads(route, assignment) {
  const downloadTask = useDownload()
  async function downloadFile(row, file) {
    await downloadTask.start(buildFileDownload(row, file))
  }

  async function downloadAssignmentZip(rows) {
    const ids = Array.isArray(rows) ? rows.map((r) => r.id) : undefined
    if (ids && !ids.length) return
    const endpoint = '/api/assignments/' + route.params.id + '/package'
    await downloadTask.start({
      endpoint: !ids
        ? endpoint
        : window.mohenDesktop?.supportsSelectedDownload
          ? endpoint + '?ids=' + ids.join(',')
          : undefined,
      ticket: { kind: 'assignment-package', ...(ids ? { ids } : {}), id: Number(route.params.id) },
      fileName: `${assignment.value.title}-${ids ? '选中' : '全部'}作业.zip`,
    })
  }

  return { downloadTask, downloadFile, downloadAssignmentZip }
}
