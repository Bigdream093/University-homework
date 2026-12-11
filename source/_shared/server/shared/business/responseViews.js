import { contentSummary } from '../base/content.js'
import { clientFileName } from '../files/fileRules.js'
import { requiredAnswerValues, requiredQuestions } from './submissions/requiredAnswers.js'

export function descriptionView(row) {
  if (!Object.hasOwn(row, 'description') || Object.hasOwn(row, 'description_summary')) return row
  return { ...row, description_summary: contentSummary(row.description, row.description_format) }
}

export function assignmentView(row) {
  return Object.hasOwn(row, 'required_answer') && !Object.hasOwn(row, 'required_questions')
    ? { ...descriptionView(row), required_questions: requiredQuestions(row.required_answer) }
    : descriptionView(row)
}

export function fileView(row, owner = row) {
  if (!Object.hasOwn(row, 'file_name') || Object.hasOwn(row, 'display_file_name')) return row
  return { ...row, display_file_name: clientFileName(owner, row) }
}

export function submissionView(row, owner = row) {
  const view = fileView(row, owner)
  if (!Object.hasOwn(row, 'answer_question')) return view
  return {
    ...view,
    required_questions: Object.hasOwn(row, 'required_questions')
      ? row.required_questions
      : requiredQuestions(row.answer_question),
    answer_values: Object.hasOwn(row, 'answer_values')
      ? row.answer_values
      : requiredAnswerValues(row.answer_question, row.content),
  }
}
