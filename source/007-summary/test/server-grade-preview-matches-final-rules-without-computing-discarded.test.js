import {
  assert,
  computeScores,
  courseSummary,
  db,
  fixture,
  previewCourseGrades,
  previewGradeSettings,
  test,
} from '../../_shared/test/_support/redundancy-regressions.js'

test('grade preview matches final rules without computing discarded saved-config scores', (t) => {
  const f = fixture({ group: true, policy: 'any', status: 'graded' })
  const individualId = Number(
    db
      .prepare(
        "INSERT INTO assignments(course_id,title,type,status,total_score,grade_weight) VALUES(?,'个人作业','online','published',100,20)",
      )
      .run(f.course.id).lastInsertRowid,
  )
  db.prepare(
    "INSERT INTO submissions(assignment_id,student_id,status,submit_count,score) VALUES(?,?,'graded',1,70)",
  ).run(individualId, f.students[0].id)
  const saved = courseSummary(f.course, { includePreviews: false })
  assert(saved.students.every((student) => student.scores && student.cells))
  const dataBefore = db.serialize()
  const prepare = db.prepare.bind(db)
  let actualConversions = 0
  const counted = (score, increment) => ({
    valueOf: () => {
      increment()
      return score
    },
  })
  t.mock.method(db, 'prepare', (sql, ...args) => {
    const statement = prepare(sql, ...args)
    if (
      sql.includes('FROM submissions s JOIN assignments') ||
      sql.includes('FROM group_submissions gs JOIN assignment_groups')
    ) {
      const all = statement.all.bind(statement)
      statement.all = (...params) =>
        all(...params).map((row) => ({
          ...row,
          score: row.score === null ? null : counted(row.score, () => actualConversions++),
        }))
    }
    return statement
  })
  for (const absentMode of ['zero', 'skip_ungraded']) {
    const body = {
      daily_ratio: 60,
      final_assignment_id: f.assignmentId,
      grade_absent_mode: absentMode,
      weights: [
        { assignment_id: individualId, grade_weight: 60 },
        { assignment_id: f.assignmentId, grade_weight: 0 },
      ],
    }
    const configured = previewGradeSettings(saved.assignments, body)
    let expectedConversions = 0
    const expected = saved.students.map((student) => ({
      id: student.id,
      scores: computeScores(
        Object.fromEntries(
          Object.entries(student.cells).map(([id, cell]) => [
            id,
            {
              ...cell,
              score:
                cell.score == null ? cell.score : counted(cell.score, () => expectedConversions++),
            },
          ]),
        ),
        configured.assignments,
        configured.config,
      ),
    }))
    actualConversions = 0
    const preview = previewCourseGrades(f.course, body)
    assert.deepEqual(preview.students, expected)
    assert.equal(preview.weights_match, true)
    assert(expectedConversions > 0)
    assert.equal(
      actualConversions,
      expectedConversions,
      'only final-config score inputs should be evaluated',
    )
  }
  assert.deepEqual(db.serialize(), dataBefore, 'preview must not modify persisted data')
})
