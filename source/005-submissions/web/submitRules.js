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

  const error = !file
    ? '尚未选择源文件'
    : !sourceCheck.extensionValid
      ? `源文件后缀不符，本作业只接受：${extensionLabel}`
      : !sourceCheck.sizeValid
        ? `源文件超过 ${fileSizeLabel} 上限`
        : ''
  items.push({ ok: !error, text: error || '源文件已选择，格式和大小符合要求' })

  if (requirePreview) {
    const count = previews.length
    items.push({
      ok: count >= 1 && count <= previewMax,
      text:
        count === 0
          ? `尚未选择预览图（最多 ${previewMax} 张）`
          : count > previewMax
            ? `预览图超过最多 ${previewMax} 张`
            : '预览图已选择，数量符合要求',
    })
  }
  return items
}

export function confirmCopy({ isLate, appendMode, replacesFile }) {
  if (!isLate && !replacesFile) return null
  const notices = []
  if (isLate) notices.push('已超过截止时间，本次提交会标记为迟交。')
  if (replacesFile) notices.push('新文件会替换此前提交的文件，旧文件将不再保留。')
  else if (appendMode) notices.push('本次文件会追加到原有文件中。')
  return {
    message: notices.join(''),
    title: isLate ? '迟交提醒' : '提交方式确认',
    confirmButtonText: isLate ? '仍要提交' : '确认替换',
    cancelButtonText: '暂不提交',
  }
}
