import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ExcelJS from 'exceljs'
import KpiTemplates from './KpiTemplates'
import * as client from '../api/client'

jest.mock('../api/client')
jest.mock('../contexts/ToastContext', () => ({ useToast: () => ({ success: jest.fn(), error: jest.fn() }) }))
const m = client as jest.Mocked<typeof client>

async function xlsxFile(rows: any[][]) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('KPI Templates')
  rows.forEach((r) => ws.addRow(r))
  const buf = await wb.xlsx.writeBuffer()
  const f = new File([buf], 'kpis.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  ;(f as any).arrayBuffer = async () => buf
  return f
}

beforeEach(() => {
  jest.resetAllMocks()
  ;(m.getKpiTemplates as jest.Mock).mockResolvedValue({ templates: [] })
  ;(m.getReviewCycles as jest.Mock)?.mockResolvedValue?.({ cycles: [] })
  for (const k of Object.keys(m)) { const f = (m as any)[k]; if (typeof f === 'function' && !f.getMockImplementation()) f.mockResolvedValue({}) }
  ;(m.getKpiTemplates as jest.Mock).mockResolvedValue({ templates: [] })
})

test('bulk upload: the server checks the rows; problems are listed by row; only the valid rows are created', async () => {
  ;(m.bulkKpiTemplates as jest.Mock)
    .mockResolvedValueOnce({ valid: 1, invalid: 1, created: 0, rows: [{ row: 2, ok: true, errors: [] }, { row: 3, ok: false, errors: ['Designation "Team Lead" does not exist (create it in Organisation Setup first)'] }] })
    .mockResolvedValueOnce({ valid: 1, invalid: 1, created: 1, rows: [{ row: 2, ok: true, errors: [] }, { row: 3, ok: false, errors: ['Designation "Team Lead" does not exist'] }] })
  const { container } = render(<KpiTemplates />)
  fireEvent.click(await screen.findByRole('button', { name: /Bulk Upload/ }))
  const file = await xlsxFile([
    ['KPI Name', 'Description', 'Designation', 'Department', 'Metric Type', 'Weight %', 'Target Value', 'RAG Green Threshold', 'RAG Amber Threshold', 'Is Mandatory (Yes/No)'],
    ['AHT', 'Average handle time', 'CS Agent', 'Customer Service', 'numeric', 25, 180, 150, 180, 'Yes'],
    ['CSAT', 'Customer satisfaction', 'Team Lead', 'Customer Service', 'percentage', 25, 90, 90, 80, 'Yes'],
  ])
  const input = container.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [file] } })
  expect(await screen.findByText(/Row 3:/)).toBeInTheDocument()
  expect(screen.getByText('1 ready')).toBeInTheDocument()
  expect(m.bulkKpiTemplates).toHaveBeenCalledWith([
    expect.objectContaining({ row: 2, name: 'AHT', designation: 'CS Agent', department: 'Customer Service' }),
    expect.objectContaining({ row: 3, name: 'CSAT', designation: 'Team Lead' }),
  ], false)
  expect(screen.getByRole('button', { name: 'Download rows with errors' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Create 1 KPI templates' }))
  await waitFor(() => expect(m.bulkKpiTemplates).toHaveBeenLastCalledWith(expect.any(Array), true))
  expect(await screen.findByText(/1 created, 1 skipped/)).toBeInTheDocument()
})
