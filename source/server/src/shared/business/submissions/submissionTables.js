const INDIVIDUAL = Object.freeze({
  ownerTable: 'submissions',
  ownerId: 'student_id',
  historyTable: 'submission_history',
  historyOwner: 'submission_id',
  previewHistory: 'submission_history_id',
  receiptSubject: 'student_id',
  receiptHistory: 'submission_history_id',
})

const GROUP = Object.freeze({
  ownerTable: 'group_submissions',
  ownerId: 'assignment_group_id',
  historyTable: 'group_submission_history',
  historyOwner: 'group_submission_id',
  previewHistory: 'group_submission_history_id',
  receiptSubject: 'assignment_group_id',
  receiptHistory: 'group_submission_history_id',
})

// Only fixed identifiers live here; callers must not pass user-provided SQL names.
export function submissionTables(group) {
  return group ? GROUP : INDIVIDUAL
}
