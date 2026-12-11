import { clientPolicy } from '../../_shared/web/shared/base/api/apiRequest.js'

export function createAssignmentForm() {
  return {
    title: '',
    assignment_summary: '',
    description: '',
    required_questions: [],
    type: 'document',
    deadline: '',
    counts_toward_grade: true,
    total_score: 100,
    allow_resubmit_count: 1,
    submission_mode: 'overwrite',
    max_file_mb: clientPolicy.defaultAssignmentFileMaxMb,
    work_mode: 'individual',
    group_submit_policy: 'designated',
    allowed_extensions: '',
    require_preview_image: false,
    preview_max_count: 3,
  }
}
