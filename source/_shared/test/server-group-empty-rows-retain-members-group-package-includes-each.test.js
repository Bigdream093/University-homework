import {
  app,
  assert,
  call,
  groupFixture,
  login,
  request,
  submissionItem,
  submissionRows,
  submit,
  test,
} from './_support/unified-workflows.js'

test('group empty rows retain members; group package includes each available history only once; archive denies grading', async () => {
  const { a, c } = await groupFixture()
  const before = await submissionRows('teacher', a.id)
  assert.equal(before.length, 1)
  assert.equal(before[0].members.length, 2)
  assert.equal(before[0].id, null)
  await call('teacher', 'put', '/assignments/' + a.id, {
    submission_mode: 'append',
  })
  const first = await submit('alice', a, 'group-package-one', 'first')
  assert.equal(first.status, 201, first.text)
  await call('teacher', 'post', first.body.api_base + '/grade', { score: 20 }, 404)
  await call(
    'teacher',
    'post',
    first.body.api_base + '/return',
    { returned_reason: '旧路由不再支持' },
    404,
  )
  const second = await submit('alice', a, 'group-package-two', 'second', 1)
  assert.equal(second.status, 201, second.text)
  const zip = await request(app)
    .get('/api/assignments/' + a.id + '/package')
    .set('Authorization', 'Bearer ' + (await login('teacher')))
    .buffer(true)
    .parse((r, cb) => {
      const list = []
      r.on('data', (c) => list.push(c))
      r.on('end', () => cb(null, Buffer.concat(list)))
    })
  assert.equal(zip.status, 200)
  let end = -1
  for (let i = zip.body.length - 22; i >= 0; i--)
    if (zip.body.readUInt32LE(i) === 0x06054b50) {
      end = i
      break
    }
  assert.ok(end >= 0)
  // Each version contains the source and its text answer.
  assert.equal(zip.body.readUInt16LE(end + 10), 4)
  await call('teacher', 'post', '/courses/' + c.id + '/archive')
  const item = submissionItem(first.body.api_base)
  await call('teacher', 'post', `/assignments/${a.id}/grade`, { score: 20, ...item }, 409)
  await call(
    'teacher',
    'post',
    `/assignments/${a.id}/batch-return`,
    { returned_reason: '不能退回', items: [item] },
    409,
  )
  assert.equal((await call('bob', 'get', first.body.api_base + '/receipts')).length, 2)
})
