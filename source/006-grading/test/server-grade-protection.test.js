import {
  assert,
  assignment,
  call,
  fixture,
  groupFixture,
  submissionRows,
  submit,
  test,
} from '../../_shared/test/_support/unified-workflows.js'

for (const kind of ['individual', 'group']) {
  test(kind + ' grading locks the scale and rejects stale grades and returns', async () => {
    const f = kind === 'group' ? await groupFixture() : await fixture()
    const a = f.a ?? (await assignment(f.c))
    const path = '/assignments/' + a.id
    const result = await submit('alice', a, 'grade-lock-' + kind)
    assert.equal(result.status, 201, result.text)
    const row = async () =>
      (await submissionRows('teacher', a.id)).find((r) => r.id === result.body.id)
    const grade = (item, score, status = 200) =>
      call('teacher', 'post', path + '/grade', { ...item, score }, status)
    await call('teacher', 'put', path, { total_score: 110 })
    await grade({ id: result.body.id, kind }, 0)
    const first = await row()
    assert.equal(first.grade_version, 1)
    const list = await call('teacher', 'get', '/courses/' + f.c.id + '/assignments')
    assert.equal(list.find((item) => item.id === a.id).score_locked, 1)
    await call('teacher', 'put', path, { total_score: 120 }, 409)
    await call('teacher', 'put', path, { title: 'Other title', total_score: 110 })
    const item = {
      id: first.id,
      kind,
      expected_submit_count: first.submit_count,
      expected_status: 'graded',
    }
    await grade(item, 88, 409)
    item.expected_grade_version = first.grade_version
    await grade(item, 95)
    await grade(item, 90, 409)
    const sendBack = () =>
      call('teacher', 'post', path + '/batch-return', {
        items: [item],
        returned_reason: 'Please revise',
      })
    assert.equal((await sendBack()).failure_count, 1)
    assert.equal((await row()).score, 95)
    item.expected_grade_version = 2
    assert.equal((await sendBack()).success_count, 1)
    assert.equal((await row()).grade_version, 3)
  })
}
