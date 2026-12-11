import {
  assert,
  countReads,
  fixture,
  originalDeadline,
  test,
} from './_support/redundancy-regressions.js'

for (const group of [false, true]) {
  for (const [status, canSubmit] of [
    [undefined, true],
    ['submitted', false],
    ['returned', true],
    ['graded', false],
  ]) {
    test(`student-page reads ${group ? 'group' : 'individual'} submission once: ${status || 'missing'}`, async (t) => {
      const f = fixture({ group, status })
      const counter = countReads(
        t,
        /^SELECT \* FROM (?:submissions WHERE assignment_id=|group_submissions WHERE assignment_group_id=)/,
      )
      const { body } = await f.get('student-page').expect(200)
      assert.equal(counter.reads.length, 1)
      assert.equal(body.context.can_submit, canSubmit)
      assert.equal(body.context.effective_deadline, originalDeadline)
      if (status) {
        assert.equal(body.submission.status, status)
        assert.equal(body.submission.comment, '内部评语')
        for (const key of ['score', 'graded_at', 'file_url'])
          assert.equal(key in body.submission, false)
      } else assert.equal(body.submission, null)
    })
  }
}
