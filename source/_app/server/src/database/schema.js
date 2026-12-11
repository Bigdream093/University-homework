export function tableExists(database, table) {
  return Boolean(
    database.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table),
  )
}

export function columnExists(database, table, column) {
  return Boolean(
    database.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name=?').get(table, column),
  )
}

// Table, column and type are fixed schema literals at call sites, never request data.
export function ensureColumn(database, table, column, type) {
  if (columnExists(database, table, column)) return false
  database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
  return true
}
