export function checkFile(selected, allowedExtensions, maxFileMb) {
  const name = String(selected?.name || '')
    .split(/[\\/]/)
    .at(-1)
  const extension =
    name.lastIndexOf('.') > 0 ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : ''
  return {
    extension,
    extensionValid: !selected || !allowedExtensions.length || allowedExtensions.includes(extension),
    sizeValid: !selected || selected.size <= maxFileMb * 1024 * 1024,
  }
}

export function buildChecklist({
  questions,
  answers,
  type,
  file,
  sourceCheck,
  extensionLabel,
  fileSizeLabel,
  requirePreview,
  previews,
  previewMax,
}) {
  const items = questions.map((question, index) => {
    const filled = !!String(answers[question.id] || '').trim()
    return {
      ok: filled,
      text: filled ? `第${index + 1}道必答题目已填写` : `尚未回答第${index + 1}道必答题目`,
    }
  })

  if (type !== 'online') {
    const error = !file
      ? '尚未选择源文件'
      : !sourceCheck.extensionValid
        ? `源文件后缀不符，本作业只接受：${extensionLabel}`
        : !sourceCheck.sizeValid
          ? `源文件超过 ${fileSizeLabel} 上限`
          : ''
    items.push({ ok: !error, text: error || '源文件已上传并符合要求' })
  }

  if (requirePreview) {
    const count = previews.length
    items.push({
      ok: count >= 1 && count <= previewMax,
      text:
        count === 0
          ? `尚未选择预览图（最多 ${previewMax} 张）`
          : count > previewMax
            ? `预览图超过最多 ${previewMax} 张`
            : '预览图上传并符合要求',
    })
  }
  return items
}

export function confirmCopy({ isLate, appendMode, replacesFile, replacesAnswer }) {
  const replacesPrevious = replacesFile || replacesAnswer
  if (!isLate && !replacesPrevious) return null

  const replacement = replacesFile
    ? '新文件会替换上一次提交的文件'
    : '新答案会覆盖上一次在线作答内容'
  const message =
    isLate && replacesPrevious
      ? `当前已超过截止时间，并且${replacement}。本次提交会被标记为“迟交”，老师可以看到。`
      : isLate && appendMode
        ? '当前已超过作业截止时间。本次重新提交的文件会作为补充保留，不会被覆盖。提交会被标记为“迟交”，老师可以看到。'
        : isLate
          ? '当前已超过作业截止时间。本次提交仍会被接收，但系统会明确标记为“迟交”，老师可以看到该状态。'
          : appendMode
            ? '本次重新提交的文件会作为补充保留，不会覆盖原文件，老师下载时会统一打包。'
            : replacesFile
              ? '本次重新提交会替换上一次提交的文件，旧文件将不再保留。'
              : '本次重新提交会覆盖上一次在线作答内容，提交历史仍会保留。'
  return {
    message,
    title: isLate ? '迟交提醒' : '提交方式确认',
    confirmButtonText: isLate ? '仍要提交' : '确认替换',
    cancelButtonText: '暂不提交',
  }
}
