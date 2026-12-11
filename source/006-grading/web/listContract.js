export function validateSubmissionPage(data) {
  if (
    !data ||
    !Array.isArray(data.rows) ||
    !Number.isFinite(data.total) ||
    !data.counts ||
    !data.stats
  )
    throw new Error('提交列表返回格式异常，请刷新重试或检查服务器版本')
  return data
}
