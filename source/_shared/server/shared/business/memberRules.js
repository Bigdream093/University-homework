export const TEST_STUDENT_NAME_MARKER = '测试员'

const supportedNameColumns = new Set(['u.name', 'm.name_snapshot'])
const marker = TEST_STUDENT_NAME_MARKER.replaceAll("'", "''")

function checkedNameColumn(column) {
  if (!supportedNameColumns.has(column)) throw new Error('不支持的测试账号姓名字段')
  return column
}

export function isTestStudentSql(column) {
  return `instr(${checkedNameColumn(column)},'${marker}')>0`
}

export function isRegularStudentSql(column) {
  return `instr(${checkedNameColumn(column)},'${marker}')=0`
}
