import { fileNameFor } from './files.js'

export function buildFileDownload(row, file) {
  const group = row.api_base.startsWith('/group-submissions/')
  return {
    endpoint: `/api${file.history_id ? `${row.api_base}/file?history_id=${file.history_id}` : `${row.api_base}/file`}`,
    ticket: { kind: 'submission-file', id: row.id, group, historyId: file.history_id },
    fileName: fileNameFor(row, file),
    fileSize: file.file_size || 0,
  }
}
