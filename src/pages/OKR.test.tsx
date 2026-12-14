import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import OKR from './OKR'
import { ToastProvider } from '../contexts/ToastContext'
import { getOkrObjectives, getOkrSummary, getDepartments, getOkrTemplates, createOkrObjective, createKeyResult } from '../api/client'

jest.mock('../api/client', () => ({
  getOkrObjectives: jest.fn(), createOkrObjective: jest.fn(), updateOkrObjective: jest.fn(), deleteOkrObjective: jest.fn(),
  getKeyResults: jest.fn(), createKeyResult: jest.fn(), updateKeyResult: jest.fn(), getOkrTemplates: jest.fn(),
  getOkrSummary: jest.fn(), getDepartments: jest.fn(),
}))

const TEMPLATES = { templates: [{ id: 't1', library_key: 'okr_cx_first_time', domain: 'Customer experience transformation', tier: 'functional', objective: 'Resolve customers\u2019 issues the first time', key_results: [
  { title: 'Raise first contact resolution', kpi_key: 'cc_fcr', kpi_name: 'First Contact Resolution (FCR)', metric_type: 'percentage', unit: '%', direction: 'higher' },
  { title: 'Cut repeat contact rate', kpi_key: 'cc_repeat', kpi_name: 'Repeat Contact Rate', metric_type: 'percentage', unit: '%', direction: 'lower' },
], guardrails: [{ key: 'cc_aht', name: 'Average Handle Time (AHT)' }], initiatives: ['Redesign the top 10 contact journeys'] }] }

beforeEach(() => {
  jest.resetAllMocks()
  ;(getOkrObjectives as jest.Mock).mockResolvedValue({ objectives: [] })
  ;(getOkrSummary as jest.Mock).mockResolvedValue({ summary: null })
  ;(getDepartments as jest.Mock).mockResolvedValue({ departments: [] })
  ;(getOkrTemplates as jest.Mock).mockResolvedValue(TEMPLATES)
  ;(createOkrObjective as jest.Mock).mockResolvedValue({ objective: { id: 'o1', title: 'x', kr_count: 0 } })
  ;(createKeyResult as jest.Mock).mockResolvedValue({ key_result: { id: 'k1' } })
})

test('an OKR template fills the objective and guardrails; only key results with "from X to Y" filled are created', async () => {
  render(<ToastProvider><OKR /></ToastProvider>)
  fireEvent.click(await screen.findByRole('button', { name: '+ Add Objective' }))
  fireEvent.change(await screen.findByLabelText('OKR template'), { target: { value: 't1' } })
  expect(screen.getByDisplayValue('Resolve customers\u2019 issues the first time')).toBeInTheDocument()
  expect(screen.getByText('Moves KPI: First Contact Resolution (FCR)')).toBeInTheDocument()
  expect(screen.getByText(/Example initiatives:/)).toBeInTheDocument()
  expect(screen.getByText(/lower is better/)).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Raise first contact resolution from'), { target: { value: '68' } })
  fireEvent.change(screen.getByLabelText('Raise first contact resolution to'), { target: { value: '78' } })
  fireEvent.click(screen.getByRole('button', { name: '+ Create Objective' }))
  await waitFor(() => expect(createKeyResult).toHaveBeenCalledTimes(1))
  expect(createOkrObjective).toHaveBeenCalledWith(expect.objectContaining({ title: 'Resolve customers\u2019 issues the first time', description: expect.stringContaining('Guardrails (keep healthy): Average Handle Time (AHT)') }))
  expect(createKeyResult).toHaveBeenCalledWith('o1', expect.objectContaining({
    title: 'Raise first contact resolution from 68% to 78%', start_value: 68, current_value: 68, target_value: 78, metric_type: 'percentage' }))
})
