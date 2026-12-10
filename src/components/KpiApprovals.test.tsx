import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import KpiApprovals from './KpiApprovals'
import { getKpiApprovals, reviewKpi } from '../api/client'

jest.mock('../api/client', () => ({ getKpiApprovals: jest.fn(), reviewKpi: jest.fn() }))
beforeEach(() => { jest.resetAllMocks() })

const row = (o: any = {}) => ({ id: 'k1', name: 'Quality', weight_pct: 20, target_value: 90, user_name: 'Asha Rao', cycle_name: 'Q1 2027',
  proposal_reason: 'Quality is the main gap from the last review.', closes_on: '2027-01-11', window_open: true, ...o })

test('manager: sees the proposal and its reason; approves inside the window', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'manager_approval', exception_allowed: false, items: [row()] })
  ;(reviewKpi as jest.Mock).mockResolvedValue({})
  render(<KpiApprovals />)
  expect(await screen.findByText(/Quality is the main gap/)).toBeInTheDocument()
  expect(screen.getByText('Approve by 11 Jan 2027')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm approve' }))
  await waitFor(() => expect(reviewKpi).toHaveBeenCalledWith('k1', 'approve', undefined, undefined))
})

test('manager: after the window the actions are gone and it says to ask HR', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'manager_approval', exception_allowed: false, items: [row({ window_open: false })] })
  render(<KpiApprovals />)
  expect(await screen.findByText(/Closed 11 Jan 2027: ask HR/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
})

test('HR: after the window an exception reason is required before confirming; send back needs what should change', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'hr_approval', exception_allowed: true, items: [row({ window_open: false })] })
  ;(reviewKpi as jest.Mock).mockResolvedValue({})
  render(<KpiApprovals />)
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
  const confirm = screen.getByRole('button', { name: 'Confirm approve' })
  expect(confirm).toBeDisabled()
  const why = 'New joiner moved into the team after the cutoff; the KPI is mandatory for the role.'
  fireEvent.change(screen.getByLabelText(/Reason for this exception/), { target: { value: why } })
  expect(confirm).toBeEnabled()
  fireEvent.click(confirm)
  await waitFor(() => expect(reviewKpi).toHaveBeenCalledWith('k1', 'approve', undefined, why))
})

test('renders nothing when there is nothing to approve', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: null, items: [] })
  const { container } = render(<KpiApprovals />)
  await waitFor(() => expect(getKpiApprovals).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})
