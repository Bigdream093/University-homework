export function stagedFilePaths(files) {
  const paths = []
  for (const file of files || []) {
    if (typeof file === 'string') paths.push(file)
    else if (file?.path) paths.push(file.path)
    if (file?.thumbnailPath) paths.push(file.thumbnailPath)
  }
  return [...new Set(paths)]
}
