import ExcelJS from 'exceljs'

// W74 - question bank bulk upload (decided 9 + 15 Dec 2026).
// One Excel template, one sheet per question type (MCQ, Fill in the blanks,
// Matching) plus an Instructions sheet. The browser reads the file and sends the
// rows; the API checks every row with the same check as a single add and adds
// the valid ones (rows with errors are skipped). "Download rows with errors"
// gives back only the failed rows, on their own sheets, with an Errors column.
// Columns are matched by header name, so column order does not matter.

export const MAX_UPLOAD_ROWS = 500
export const MAX_BLANKS = 5
export const MAX_PAIRS = 8

export const SHEETS = {
  mcq: 'MCQ',
  fill_blank: 'Fill in the blanks',
  matching: 'Matching',
} as const
export type SheetType = keyof typeof SHEETS

const TAIL = ['Explanation', 'Topic', 'Difficulty']
export const HEADERS: Record<SheetType, string[]> = {
  mcq: ['Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct (A-D)', ...TAIL],
  fill_blank: ['Question (mark each blank with ___)', ...Array.from({ length: MAX_BLANKS }, (_, i) => `Blank ${i + 1} answers`), ...TAIL],
  matching: ['Question', ...Array.from({ length: MAX_PAIRS }, (_, i) => [`Left ${i + 1}`, `Right ${i + 1}`]).flat(), ...TAIL],
}

const INSTRUCTIONS = [
  ['Kinalys question bank upload'],
  [''],
  ['1. Fill in any of the three sheets: MCQ, Fill in the blanks, Matching. Leave the others empty.'],
  ['2. The questions go into the bank selected on screen when you upload (a process, the general bank, or a course).'],
  [`3. At most ${MAX_UPLOAD_ROWS} questions per upload, across all sheets.`],
  ['4. Rows with errors are skipped; download them, fix them and upload just that file.'],
  [''],
  ['MCQ'],
  ['  Four options; Correct is A, B, C or D.'],
  ['Fill in the blanks'],
  [`  Mark each blank in the question with ___ (three underscores), up to ${MAX_BLANKS} blanks.`],
  ['  Put the accepted answers for blank 1 in "Blank 1 answers", and so on. Several accepted answers: separate them with |'],
  ['  Example: "The capital of France is ___."  Blank 1 answers: Paris | Paris city'],
  ['  Capital letters and extra spaces are ignored when marking. Every blank must be right to get the mark.'],
  ['Matching'],
  [`  2 to ${MAX_PAIRS} pairs: Left 1 matches Right 1, and so on. Learners see the right column shuffled.`],
  ['  Each correct pair earns part of the mark (3 of 4 pairs = 75% of that question).'],
  ['All sheets'],
  ['  Explanation (optional) is shown after the test. Topic is optional. Difficulty: easy, medium or hard (default medium).'],
]

/** A row as sent to POST /pkt/questions/bulk, plus its original cells (for the error download). */
export interface UploadRow {
  sheet: string
  row: number
  question_type: SheetType
  question: string
  option_a?: string; option_b?: string; option_c?: string; option_d?: string
  correct_option?: string
  blanks?: string[][]
  pairs?: { left: string; right: string }[]
  explanation?: string
  topic?: string
  difficulty?: string
}
export interface ParsedRow { send: UploadRow; cells: string[] }
export interface ParsedFile { rows: ParsedRow[]; headers: Record<string, string[]> }

export class SheetError extends Error {}

function cellText(v: any): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'object') {
    if (typeof v.text === 'string') return v.text
    if (Array.isArray(v.richText)) return v.richText.map((t: any) => t.text).join('')
    if ('result' in v) return v.result == null ? '' : String(v.result)
    if (v instanceof Date) return v.toISOString().slice(0, 10)
    return ''
  }
  return String(v)
}

const norm = (h: string) => h.toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim()

export async function buildTemplate(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook()
  const ins = wb.addWorksheet('Instructions')
  INSTRUCTIONS.forEach((r) => ins.addRow(r))
  ins.getColumn(1).width = 110
  ins.getRow(1).font = { bold: true, size: 14 }
  ;(Object.keys(SHEETS) as SheetType[]).forEach((t) => {
    const ws = wb.addWorksheet(SHEETS[t])
    ws.addRow(HEADERS[t])
    ws.getRow(1).font = { bold: true }
    ws.columns.forEach((c, i) => { c.width = i === 0 ? 50 : 22 })
    ws.views = [{ state: 'frozen', ySplit: 1 }]
  })
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>
}

/** Reads an uploaded workbook into rows (blank rows ignored). Throws SheetError with a plain message. */
export async function parseWorkbook(buf: ArrayBuffer): Promise<ParsedFile> {
  const wb = new ExcelJS.Workbook()
  try { await wb.xlsx.load(buf) } catch { throw new SheetError('The file could not be read. Use the Kinalys template (.xlsx).') }
  const rows: ParsedRow[] = []
  const headers: Record<string, string[]> = {}
  let known = 0
  for (const t of Object.keys(SHEETS) as SheetType[]) {
    const ws = wb.worksheets.find((w) => norm(w.name) === norm(SHEETS[t]))
    if (!ws) continue
    known++
    const grid: string[][] = []
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      const vals = row.values as any[]
      const arr: string[] = []
      for (let c = 1; c < vals.length; c++) arr.push(cellText(vals[c]))
      grid[n - 1] = arr
    })
    const head = (grid[0] ?? []).map((h) => String(h ?? ''))
    headers[SHEETS[t]] = head
    const col = (name: string) => head.findIndex((h) => norm(h) === norm(name))
    if (col('Question') < 0 && col(HEADERS[t][0]) < 0) throw new SheetError(`The "${SHEETS[t]}" sheet has no Question column. Use the Kinalys template.`)
    const qCol = col('Question') >= 0 ? col('Question') : col(HEADERS[t][0])
    for (let i = 1; i < grid.length; i++) {
      const cells = (grid[i] ?? []).map((v) => String(v ?? ''))
      if (!cells.some((v) => v.trim())) continue
      const get = (name: string) => { const k = col(name); return k < 0 ? '' : (cells[k] ?? '').trim() }
      const base = {
        sheet: SHEETS[t], row: i + 1, question_type: t, question: (cells[qCol] ?? '').trim(),
        explanation: get('Explanation'), topic: get('Topic'), difficulty: get('Difficulty'),
      }
      let send: UploadRow
      if (t === 'mcq') {
        send = { ...base, option_a: get('Option A'), option_b: get('Option B'), option_c: get('Option C'), option_d: get('Option D'), correct_option: get('Correct') }
      } else if (t === 'fill_blank') {
        send = { ...base, blanks: Array.from({ length: MAX_BLANKS }, (_, b) => get(`Blank ${b + 1} answers`).split('|').map((s) => s.trim()).filter(Boolean)) }
      } else {
        send = { ...base, pairs: Array.from({ length: MAX_PAIRS }, (_, p) => ({ left: get(`Left ${p + 1}`), right: get(`Right ${p + 1}`) })).filter((p) => p.left || p.right) }
      }
      rows.push({ send, cells })
    }
  }
  if (known === 0) throw new SheetError('No MCQ, "Fill in the blanks" or Matching sheet found. Use the Kinalys template.')
  if (rows.length === 0) throw new SheetError('The file has no questions.')
  if (rows.length > MAX_UPLOAD_ROWS) throw new SheetError(`Up to ${MAX_UPLOAD_ROWS} questions per upload; this file has ${rows.length}. Split it and upload it in parts.`)
  return { rows, headers }
}

/** Only the failed rows, each on its own type's sheet, with an Errors column. Formula-safe. */
export async function buildErrorWorkbook(file: ParsedFile, results: { sheet: string; row: number; ok: boolean; errors: string[] }[]): Promise<ArrayBuffer> {
  const bad = new Map(results.filter((r) => !r.ok).map((r) => [`${r.sheet}#${r.row}`, r.errors.join('; ')]))
  const wb = new ExcelJS.Workbook()
  for (const t of Object.keys(SHEETS) as SheetType[]) {
    const name = SHEETS[t]
    const failed = file.rows.filter((r) => r.send.sheet === name && bad.has(`${name}#${r.send.row}`))
    if (!failed.length) continue
    const ws = wb.addWorksheet(name)
    const head = file.headers[name]?.length ? file.headers[name] : HEADERS[t]
    ws.addRow([...head, 'Errors'])
    ws.getRow(1).font = { bold: true }
    for (const r of failed) {
      const cells = head.map((_h, i) => r.cells[i] ?? '')
      ws.addRow([...cells, bad.get(`${name}#${r.send.row}`)].map((v) => (typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v)))
    }
  }
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>
}

export function downloadBuffer(buf: ArrayBuffer, filename: string) {
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url)
}
