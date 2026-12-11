import { db } from '../../../../../_app/server/src/database/db.js'
import { fail, idValue } from '../access.js'
import { submissionAccess } from './submissionQueries.js'
import { resolveUploadPath } from '../../files/storage/paths.js'
import { cleanLegacyTimelinessSuffix } from '../../files/fileRules.js'
import { formatRequiredAnswerText } from './requiredAnswers.js'

export function serveSubmissionFile({
  submissionId,
  historyId,
  group,
  user,
  res,
  next = () => {},
}) {
  const context = submissionAccess(submissionId, user, group)
  let row = context.row
  if (historyId !== undefined && historyId !== null) {
    const id = idValue(historyId)
    row = db
      .prepare(`SELECT * FROM ${context.history} WHERE id=? AND ${context.foreign}=?`)
      .get(id, context.row.id)
    if (!row || !['available', 'online'].includes(row.file_state)) fail(404, '原文件已替换或不可用')
  }
  if (row.file_url) {
    const file = resolveUploadPath(row.file_url, { mustExist: true })
    if (!file) fail(404, '文件不存在')
    return res.download(file, cleanLegacyTimelinessSuffix(row.file_name), (error) => {
      if (error && !res.headersSent) next(error)
    })
  }
  if (row.content) {
    const answer = formatRequiredAnswerText(row.answer_question, row.content)
    return res.attachment('answer.txt').type('text/plain; charset=utf-8').send(answer)
  }
  fail(404, '文件不存在')
}
