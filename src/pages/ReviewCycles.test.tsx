import { render, screen } from '@testing-library/react'
import ReviewCycles from './ReviewCycles'
import { getReviewCycles, updateCycle } from '../api/client'
import { fireEvent, waitFor } from '@testing-library/react'

jest.mock('../api/client', () => ({ getReviewCycles: jest.fn(), createCycle: jest.fn(), activateCycle: jest.fn(), updateCycle: jest.fn() }))
jest.mock('../contexts/ToastContext', () => ({ useToast: () => ({ success: jest.fn(), error: jest.fn() }) }))

const base = { cycle_type: 'quarterly', methodology: 'copc', is_current: true, proposal_cutoff_day: 5, manager_approval_day: 10, hr_approval_day: 15, kpis_live_day: 20 }

test('Stage C: an active cycle shows its submission deadline and that it closes automatically', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [
    { ...base, id: 'c1', name: 'Q4 2026', status: 'active', start_date: '2026-10-01', end_date: '2026-12-31', submission_deadline: '2027-01-07', can_close: false,
      kpi_setting: { proposal_cutoff: '2026-10-07', manager_approval: '2026-10-09', hr_approval: '2026-10-12', kpis_live: '2026-10-12', proposals_close: '2026-10-09', manager_close: '2026-10-11', hr_close: '2026-10-14' }, kpi_setting_passed: true },
    { ...base, id: 'd1', name: 'Q1 2026', status: 'draft', is_current: false, start_date: '2026-01-01', end_date: '2026-03-31', start_passed: true },
    { ...base, id: 'd2', name: 'Q1 2027', status: 'draft', is_current: false, start_date: '2027-01-01', end_date: '2027-03-31', start_passed: false },
    { ...base, id: 'c2', name: 'Q3 2026', status: 'active', is_current: false, start_date: '2026-07-01', end_date: '2026-09-30', submission_deadline: '2026-10-07', can_close: true },
  ] })
  render(<ReviewCycles />)
  expect(await screen.findByText(/Results due by 7 Jan 2027, then the cycle closes automatically/)).toBeInTheDocument()
  expect(screen.getByText(/KPI setting: proposals close 9 Oct 2026, manager approvals 11 Oct 2026, HR approvals 14 Oct 2026 \(closed: HR exceptions only\)/)).toBeInTheDocument()
  expect(screen.getByText(/Results deadline passed \(7 Oct 2026\): closes automatically tonight/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /close/i })).toBeNull()
  // Drafts: one past its start date cannot start; a future one can be started early.
  expect(screen.getByText('Start date passed: cannot start late')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Start now' })).toHaveLength(1)
})

test('a draft can be edited (e.g. the year typo); only the changed fields are sent', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [
    { ...base, id: 'd2', name: 'Q1 2026', status: 'draft', is_current: false, methodology: 'universal', start_date: '2027-01-01', end_date: '2027-03-31', start_passed: false },
  ] })
  ;(updateCycle as jest.Mock).mockResolvedValue({})
  render(<ReviewCycles />)
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
  expect(screen.getByText('Edit draft: Q1 2026')).toBeInTheDocument()
  fireEvent.change(screen.getByDisplayValue('Q1 2026'), { target: { value: 'Q1 2027' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(updateCycle).toHaveBeenCalledWith('d2', { name: 'Q1 2027' }))
})
