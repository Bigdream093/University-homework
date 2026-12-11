import ExcelJS from 'exceljs'

export function styledWorksheet(workbook, name, columns) {
  const sheet = workbook.addWorksheet(name)
  sheet.columns = columns
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2854B5' } }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  return sheet
}

export function sendWorkbook(res, workbook, fileName) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  )
  return workbook.xlsx.write(res).then(() => res.end())
}

export function createWorkbook() {
  return new ExcelJS.Workbook()
}
