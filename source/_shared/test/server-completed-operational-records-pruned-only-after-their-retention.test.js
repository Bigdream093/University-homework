import { assert, db, nowText, pruneOperationalRecords, test } from './_support/unified-workflows.js'

test('completed operational records are pruned only after their retention windows', () => {
  const old = '2020-01-01 00:00:00',
    recent = nowText()
  db.prepare(
    "INSERT INTO operation_requests(actor_id,kind,target_id,request_id,state,created_at,updated_at) VALUES(1,'submission',1,'old-operation','succeeded',?,?)",
  ).run(old, old)
  db.prepare(
    "INSERT INTO operation_requests(actor_id,kind,target_id,request_id,state,created_at,updated_at) VALUES(1,'submission',1,'recent-operation','succeeded',?,?)",
  ).run(recent, recent)
  db.prepare(
    "INSERT INTO file_cleanup_jobs(path,reason,state,created_at,completed_at) VALUES('old-cleanup','test','removed',?,?)",
  ).run(old, old)
  db.prepare(
    "INSERT INTO storage_quarantine(original_path,quarantine_path,quarantined_at,deleted_at) VALUES('old-original','old-quarantine',?,?)",
  ).run(old, old)
  const result = pruneOperationalRecords()
  assert.deepEqual(result, { operation: 1, cleanup: 1, quarantine: 1 })
  assert.equal(
    db
      .prepare("SELECT count(*) n FROM operation_requests WHERE request_id='recent-operation'")
      .get().n,
    1,
  )
})
