export function materialFileDownload(material) {
  return {
    endpoint: `/api/materials/${material.id}/file`,
    ticket: { kind: 'material', id: material.id },
    fileName: material.file_name || '资料',
    fileSize: material.file_size || 0,
  }
}
