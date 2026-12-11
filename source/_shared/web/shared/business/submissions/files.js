export function fileNameFor(_row, source) {
  return source.display_file_name || source.file_name || '作业文件'
}
function rowFiles(row) {
  if (row.files?.length) return row.files
  if (row.file_name)
    return [
      {
        history_id: null,
        file_name: row.file_name,
        display_file_name: row.display_file_name,
        file_size: row.file_size,
        is_late: row.is_late,
        submitted_at: row.submitted_at,
      },
    ]
  return row.content
    ? [
        {
          history_id: null,
          file_name: null,
          content: row.content,
          is_late: row.is_late,
          submitted_at: row.submitted_at,
        },
      ]
    : []
}

export function sourceFilesOf(row) {
  return rowFiles(row).filter((file) => file.file_name)
}

// 有学号与姓名的行按规范命名展示，其余退回原始文件名（含清理后的遗留迟交后缀）。
export function displayFileName(row, file) {
  return fileNameFor(row, file)
}
