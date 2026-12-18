import { assert, call, course, db, student, teacher, test } from './_support/server-rule-api.js'

test('结构化题目与答案在服务端转换，旧存储格式、草稿恢复、长度和题目版本校验保持兼容', async () => {
  const questions = [{ id: 'q1', title: '用时', guidance: '小时', maxChars: 3 }]
  await call(teacher, 'post', '/courses/' + course.id + '/required-questions/validate')
    .send({ questions: [{ ...questions[0], guidance: null }] })
    .expect(400)
  const a = (
    await call(teacher, 'post', '/courses/' + course.id + '/assignments').send({
      assignment_summary: '作业任务说明',
      title: '必答题作业',
      type: 'document',
      status: 'published',
      required_questions: questions,
    })
  ).body
  assert.deepEqual(a.required_questions, questions)
  const wire = JSON.stringify({ answers: { q1: '2小时' } })
  const metadata = { content: wire, answer_question: a.required_answer }
  await call(student, 'post', '/assignments/' + a.id + '/submission-check')
    .send({ metadata, files: [{ role: 'source', name: 'work.txt', size: 2 }] })
    .expect(200)
  await call(student, 'post', '/assignments/' + a.id + '/submission-check')
    .send({
      metadata: { ...metadata, content: JSON.stringify({ answers: { q1: '超过三个字' } }) },
      files: [{ role: 'source', name: 'work.txt', size: 2 }],
    })
    .expect(400)
  await call(student, 'post', '/assignments/' + a.id + '/submission-check')
    .send({
      metadata: { ...metadata, content: JSON.stringify({ answers: { other: '答案' } }) },
      files: [{ role: 'source', name: 'work.txt', size: 2 }],
    })
    .expect(400)
  const submitted = (
    await call(student, 'post', '/assignments/' + a.id + '/submit')
      .field({ ...metadata, base_version: 0 })
      .attach('file', Buffer.from('ok'), 'work.txt')
      .expect(201)
  ).body
  const stored = db.prepare('SELECT content FROM submissions WHERE id=?').get(submitted.id).content
  assert.equal(JSON.parse(stored).kind, 'required-answers')
  const page = (await call(student, 'get', '/assignments/' + a.id + '/student-page').expect(200))
    .body
  assert.deepEqual(page.submission.answer_values, { q1: '2小时' })
  for (const content of [wire, stored])
    assert.deepEqual(
      (
        await call(student, 'post', '/assignments/' + a.id + '/answer-view')
          .send({ content })
          .expect(200)
      ).body.answer_values,
      { q1: '2小时' },
    )
  await call(student, 'post', '/assignments/' + a.id + '/submit')
    .send({ ...metadata, answer_question: '过期题目', base_version: 1 })
    .expect(409)
})
