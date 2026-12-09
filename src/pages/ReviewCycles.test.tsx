import { render, screen } from '@testing-library/react'
import ReviewCycles from './ReviewCycles'
import { getReviewCycles } from '../api/client'

jest.mock('../api/client', () => ({ getReviewCycles: jest.fn(), createCycle: jest.fn(), activateCycle: jest.fn() }))
jest.mock('../contexts/ToastContext', () => ({ useToast: () => ({ success: jest.fn(), error: jest.fn() }) }))

const base = { cycle_type: 'quarterly', methodology: 'copc', is_current: true, proposal_cutoff_day: 5, manager_approval_day: 10, hr_approval_day: 15, kpis_live_day: 20 }

test('Stage C: an active cycle shows its submission deadline and that it closes automatically', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [
    { ...base, id: 'c1', name: 'Q4 2026', status: 'active', start_date: '2026-10-01', end_date: '2026-12-31', submission_deadline: '2027-01-07', can_close: false,
      kpi_setting: { proposal_cutoff: '2026-10-07', manager_approval: '2026-10-09', hr_approval: '2026-10-12', kpis_live: '2026-10-12' }, kpi_setting_passed: true },
    { ...base, id: 'c2', name: 'Q3 2026', status: 'active', is_current: false, start_date: '2026-07-01', end_date: '2026-09-30', submission_deadline: '2026-10-07', can_close: true },
  ] })
  render(<ReviewCycles />)
  expect(await screen.findByText(/Results due by 7 Jan 2027, then the cycle closes automatically/)).toBeInTheDocument()
  expect(screen.getByText(/KPI setting: proposals by 7 Oct 2026, live by 12 Oct 2026 \(passed\)/)).toBeInTheDocument()
  expect(screen.getByText(/Results deadline passed \(7 Oct 2026\): closes automatically tonight/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /close/i })).toBeNull()
})
