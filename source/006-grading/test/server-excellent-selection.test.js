import {
  test,
  assert,
  fixture,
  groupFixture,
  assignment,
  submit,
  call,
  login,
  app,
  request,
  ExcelJS,
} from '../../_shared/test/_support/unified-workflows.js'

async function binary(url) {
  const result = await request(app)
    .get(url)
    .buffer(true)
    .parse((res, cb) => {
      const bytes = []
      res.on('data', (b) => bytes.push(b))
      res.on('end', () => cb(null, Buffer.concat(bytes)))
    })
  assert.equal(result.status, 200)
  return result.body
}
for (const group of [false, true]) {
  test('excellent and selected downloads ' + (group ? 'group' : 'individual'), async () => {
    const f = group ? await groupFixture() : await fixture()
    const a = f.a ?? (await assignment(f.c))
    const upload = await submit('alice', a, 'excellent-case-first')
    assert.equal(upload.status, 201, upload.text)
    const path = '/assignments/' + a.id
    const item = {
      id: upload.body.id,
      kind: group ? 'group' : 'individual',
      expected_submit_count: 1,
      excellent: true,
    }
    await call('alice', 'put', path + '/excellent', item, 403)
    await call('teacher', 'put', path + '/excellent', item)
    const list = () => call('teacher', 'get', path + '/submissions?status=excellent')
    assert.equal((await list()).total, 1)
    const student = await call('alice', 'get', path + '/my-submission')
    assert.equal(Object.hasOwn(student, 'excellent'), false)
    const ticket = await call('teacher', 'post', '/downloads/ticket', {
      kind: 'excellent-list',
      id: a.id,
    })
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(await binary(ticket.url))
    assert.equal(book.worksheets[0].rowCount, group ? 3 : 2)
    if (!group) await submit('bob', a, 'excellent-case-other')
    const auth = 'Bearer ' + (await login('teacher'))
    await request(app)
      .get('/api' + path + '/package?ids=')
      .set('Authorization', auth)
      .expect(400)
    const pkg = { kind: 'assignment-package', id: a.id, ids: [item.id] }
    await call('teacher', 'post', '/downloads/ticket', { ...pkg, ids: [] }, 400)
    const zip = await binary((await call('teacher', 'post', '/downloads/ticket', pkg)).url)
    const names = []
    for (let pos = zip.indexOf('PK\x01\x02'); pos >= 0; pos = zip.indexOf('PK\x01\x02', pos + 4)) {
      names.push(zip.toString('utf8', pos + 46, pos + 46 + zip.readUInt16LE(pos + 28)))
    }
    assert.ok(names.length)
    assert.ok(names.every((n) => !n.includes('/') && !n.includes('\\') && !n.includes('bob')))
    const next = await submit('alice', a, 'excellent-case-again', 'updated', 1)
    assert.equal(next.status, 201, next.text)
    assert.equal((await list()).total, 0)
    await call('teacher', 'put', path + '/excellent', item, 409)
  })
}
