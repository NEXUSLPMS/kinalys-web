import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ExcelJS from 'exceljs'
import QuizRunner, { QuizResult, type PktResult } from './QuizRunner'
import QuestionBank from './QuestionBank'
import { buildErrorWorkbook, buildTemplate, parseWorkbook, SheetError, HEADERS } from '../../utils/questionSheet'
import { submitPktTest, bulkPktQuestions, getPktQuestions, getPktProcesses, createPktQuestion } from '../../api/client'

// W74 - fill in the blanks, matching, and the Excel bulk upload.

jest.mock('../../api/client', () => ({
  submitPktTest: jest.fn(),
  bulkPktQuestions: jest.fn(),
  getPktQuestions: jest.fn(),
  getPktProcesses: jest.fn(),
  createPktQuestion: jest.fn(),
  deletePktQuestion: jest.fn(),
}))

const FILL = { id: 'f1', question_type: 'fill_blank' as const, question: 'Capital of France: ___, river: ___.', blank_count: 2 }
const MATCH = { id: 'm1', question_type: 'matching' as const, question: 'Match the metric',
  lefts: [{ index: 0, text: 'CSAT' }, { index: 1, text: 'AHT' }], rights: ['Handle time', 'Satisfaction'] }

test('quiz: fill in the blanks and matching send their own answer shapes', async () => {
  (submitPktTest as jest.Mock).mockResolvedValue({ score_pct: 75 })
  const done = jest.fn()
  render(<QuizRunner testId="t1" questions={[FILL, MATCH]} title="T" passMarkPct={70} onFinished={done} onExit={() => {}} />)
  expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Blank 1'), { target: { value: 'Paris' } })
  expect(screen.getByRole('button', { name: /Next/ })).toBeEnabled()
  fireEvent.change(screen.getByLabelText('Blank 2'), { target: { value: 'Seine' } })
  fireEvent.click(screen.getByRole('button', { name: /Next/ }))
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Choose\u2026', 'Handle time', 'Satisfaction', 'Choose\u2026', 'Handle time', 'Satisfaction'])
  fireEvent.change(screen.getByLabelText('Match for CSAT'), { target: { value: 'Satisfaction' } })
  fireEvent.click(screen.getByRole('button', { name: /Submit \(1 unanswered|Submit test/ }))
  await waitFor(() => expect(done).toHaveBeenCalled())
  expect((submitPktTest as jest.Mock).mock.calls[0][0].answers).toEqual([
    { question_id: 'f1', blanks: ['Paris', 'Seine'] },
    { question_id: 'm1', matches: [{ left: 0, right: 'Satisfaction' }] },
  ])
})

test('answer review: per-pair ticks with the correct match, and "Partly correct, 3 of 4"', () => {
  const result: PktResult = {
    test_id: 't', kind: 'practice', score_pct: 88, correct: 1, partial: 1, total: 2, time_taken_seconds: 30, pass_mark_pct: 70, pass: true, course: null,
    answers: [
      { question_id: 'm1', question_type: 'matching', question: 'Match the metric', is_correct: false, partial: true, correct_pairs: 3, total_pairs: 4,
        pairs: [{ left: 'CSAT', your_right: 'Satisfaction', correct_right: 'Satisfaction', ok: true },
                { left: 'NPS', your_right: 'Handle time', correct_right: 'Recommend', ok: false }] },
      { question_id: 'f1', question_type: 'fill_blank', question: 'Capital ___', is_correct: true, partial: false,
        blanks: [{ your_answer: 'paris', accepted: ['Paris'], ok: true }] },
    ],
  }
  render(<QuizResult result={result} onBack={() => {}} />)
  expect(screen.getByText(/1 fully correct, 1 partly correct, of 2/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Show answers' }))
  expect(screen.getByText('Partly correct, 3 of 4')).toBeInTheDocument()
  expect(screen.getByText('Recommend')).toBeInTheDocument()
  expect(screen.getAllByText('\u2713').length).toBe(2)
  expect(screen.getAllByText('\u2717').length).toBe(1)
})

async function workbook(fill: (wb: ExcelJS.Workbook) => void) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await buildTemplate())
  fill(wb)
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>
}

test('template: Instructions plus one sheet per type; a filled template reads back into rows', async () => {
  const buf = await workbook((wb) => {
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Instructions', 'MCQ', 'Fill in the blanks', 'Matching'])
    wb.getWorksheet('MCQ')!.addRow(['Pick C', 'w', 'x', 'y', 'z', 'C', 'because', 'Basics', 'easy'])
    wb.getWorksheet('Fill in the blanks')!.addRow(['Capital ___ on the ___', ' Paris | Paris city ', 'Seine'])
    wb.getWorksheet('Matching')!.addRow([])
    wb.getWorksheet('Matching')!.addRow(['Match', 'CSAT', 'Satisfaction', 'AHT', 'Handle time'])
  })
  const f = await parseWorkbook(buf)
  expect(f.rows.map((r) => [r.send.sheet, r.send.row])).toEqual([['MCQ', 2], ['Fill in the blanks', 2], ['Matching', 3]])
  expect(f.rows[0].send).toMatchObject({ question_type: 'mcq', option_c: 'y', correct_option: 'C', topic: 'Basics', difficulty: 'easy' })
  expect(f.rows[1].send.blanks).toEqual([['Paris', 'Paris city'], ['Seine'], [], [], []])
  expect(f.rows[2].send.pairs).toEqual([{ left: 'CSAT', right: 'Satisfaction' }, { left: 'AHT', right: 'Handle time' }])
  expect(HEADERS.matching).toHaveLength(1 + 16 + 3)
})

test('template: refuses an empty file, a foreign file and more than 500 rows', async () => {
  await expect(parseWorkbook(await workbook(() => {}))).rejects.toThrow('The file has no questions.')
  const other = new ExcelJS.Workbook(); other.addWorksheet('Users').addRow(['Email'])
  await expect(parseWorkbook(await other.xlsx.writeBuffer() as ArrayBuffer)).rejects.toThrow(SheetError)
  const big = await workbook((wb) => { for (let i = 0; i < 501; i++) wb.getWorksheet('MCQ')!.addRow([`Q${i}`, 'a', 'b', 'c', 'd', 'A']) })
  await expect(parseWorkbook(big)).rejects.toThrow(/Up to 500 questions per upload; this file has 501/)
})

test('rows with errors: only the failed rows, on their own sheet, original cells plus an Errors column', async () => {
  const f = await parseWorkbook(await workbook((wb) => {
    wb.getWorksheet('MCQ')!.addRow(['Good', 'a', 'b', 'c', 'd', 'A'])
    wb.getWorksheet('MCQ')!.addRow(['=Bad', 'a', 'b', 'c', 'd', 'E'])
    wb.getWorksheet('Matching')!.addRow(['Match', 'x', 'y'])
  }))
  const out = new ExcelJS.Workbook()
  await out.xlsx.load(await buildErrorWorkbook(f, [
    { sheet: 'MCQ', row: 2, ok: true, errors: [] },
    { sheet: 'MCQ', row: 3, ok: false, errors: ['The correct answer must be A, B, C or D'] },
    { sheet: 'Matching', row: 2, ok: false, errors: ['A matching question needs 2 to 8 pairs'] },
  ]))
  expect(out.worksheets.map((w) => w.name)).toEqual(['MCQ', 'Matching'])
  const mcq = out.getWorksheet('MCQ')!
  expect(mcq.rowCount).toBe(2)
  const head = (mcq.getRow(1).values as any[]).slice(1)
  expect(head[head.length - 1]).toBe('Errors')
  const vals = (mcq.getRow(2).values as any[]).slice(1)
  expect(vals[0]).toBe("'=Bad")
  expect(vals[5]).toBe('E')
  expect(vals[vals.length - 1]).toBe('The correct answer must be A, B, C or D')
})

test('bank screen: the upload checks first, shows the problems, then adds only on confirm into the selected bank', async () => {
  (getPktProcesses as jest.Mock).mockResolvedValue({ processes: [] });
  (getPktQuestions as jest.Mock).mockResolvedValue({ questions: [] })
  const buf = await workbook((wb) => {
    wb.getWorksheet('MCQ')!.addRow(['Good', 'a', 'b', 'c', 'd', 'A'])
    wb.getWorksheet('MCQ')!.addRow(['Bad', 'a', 'b', 'c', 'd', 'E'])
  });
  (bulkPktQuestions as jest.Mock)
    .mockResolvedValueOnce({ rows: [{ sheet: 'MCQ', row: 2, ok: true, errors: [] }, { sheet: 'MCQ', row: 3, ok: false, errors: ['The correct answer must be A, B, C or D'] }], valid: 1, invalid: 1, created: 0, by_type: { mcq: 1, fill_blank: 0, matching: 0 } })
    .mockResolvedValueOnce({ rows: [], valid: 1, invalid: 1, created: 1, by_type: { mcq: 1 } })
  render(<QuestionBank fixedCourseId="c1" />)
  fireEvent.click(screen.getByRole('button', { name: 'Upload from Excel' }))
  expect(screen.getByText("this course's assessment bank")).toBeInTheDocument()
  const file = { name: 'q.xlsx', arrayBuffer: async () => buf } as unknown as File
  fireEvent.change(screen.getByLabelText('Question file'), { target: { files: [file] } })
  await screen.findByText(/MCQ, row 3: The correct answer must be A, B, C or D/)
  expect((bulkPktQuestions as jest.Mock).mock.calls[0][0]).toEqual({ course_id: 'c1' })
  expect((bulkPktQuestions as jest.Mock).mock.calls[0][2]).toBe(false)
  expect(screen.getByRole('button', { name: 'Download rows with errors' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Add 1 question' }))
  await screen.findByText(/1 question added\. 1 row with errors skipped\./)
  expect((bulkPktQuestions as jest.Mock).mock.calls[1][2]).toBe(true)
})

test('bank screen: adding a matching question by hand sends the filled pairs', async () => {
  (getPktProcesses as jest.Mock).mockResolvedValue({ processes: [] });
  (getPktQuestions as jest.Mock).mockResolvedValue({ questions: [] });
  (createPktQuestion as jest.Mock).mockResolvedValue({})
  render(<QuestionBank fixedCourseId="c1" />)
  fireEvent.click(screen.getByRole('button', { name: 'Add question' }))
  fireEvent.change(screen.getByLabelText('Question type'), { target: { value: 'matching' } })
  fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Match' } })
  fireEvent.change(screen.getByLabelText('Left 1'), { target: { value: 'CSAT' } })
  fireEvent.change(screen.getByLabelText('Right 1'), { target: { value: 'Satisfaction' } })
  expect(screen.getByRole('button', { name: 'Save question' })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Left 2'), { target: { value: 'AHT' } })
  fireEvent.change(screen.getByLabelText('Right 2'), { target: { value: 'Handle time' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save question' }))
  await waitFor(() => expect(createPktQuestion).toHaveBeenCalled())
  expect((createPktQuestion as jest.Mock).mock.calls[0][0]).toMatchObject({
    question_type: 'matching', course_id: 'c1', pairs: [{ left: 'CSAT', right: 'Satisfaction' }, { left: 'AHT', right: 'Handle time' }] })
})
