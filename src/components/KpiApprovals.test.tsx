import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import KpiApprovals from './KpiApprovals'
import { getKpiApprovals, reviewKpi } from '../api/client'

jest.mock('../api/client', () => ({ getKpiApprovals: jest.fn(), reviewKpi: jest.fn() }))
beforeEach(() => { jest.resetAllMocks() })

const row = (o: any = {}) => ({ id: 'k1', name: 'Quality', weight_pct: 20, target_value: 90, user_name: 'Asha Rao', cycle_name: 'Q1 2027',
  proposal_reason: 'Quality is the main gap from the last review.', closes_on: '2027-01-11', window_open: true, ...o })

test('manager: sees the proposal and its reason; approves inside the window', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', exception_allowed: false, items: [row()] })
  ;(reviewKpi as jest.Mock).mockResolvedValue({})
  render(<KpiApprovals />)
  expect(await screen.findByText(/Quality is the main gap/)).toBeInTheDocument()
  expect(screen.getByText('Approve by 11 Jan 2027')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm approve' }))
  await waitFor(() => expect(reviewKpi).toHaveBeenCalledWith('k1', 'approve', undefined, undefined))
})

test('manager: after the window the actions are gone and it says to ask HR', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', exception_allowed: false, items: [row({ window_open: false })] })
  render(<KpiApprovals />)
  expect(await screen.findByText(/Closed 11 Jan 2027: ask HR/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
})

test('HR: an overdue item needs an exception reason before confirming', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', exception_allowed: true, items: [row({ window_open: false, as_exception: true })] })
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
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', items: [] })
  const { container } = render(<KpiApprovals />)
  await waitFor(() => expect(getKpiApprovals).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})

test('no send back: reject needs a reason or what to change; the proposer is named', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', exception_allowed: false, items: [row({ proposed_by_name: 'Ravi TL' })] })
  ;(reviewKpi as jest.Mock).mockResolvedValue({})
  render(<KpiApprovals />)
  expect(await screen.findByText('proposed by Ravi TL')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Send back' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
  const confirm = screen.getByRole('button', { name: 'Confirm reject' })
  expect(confirm).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/what should change \(shown to Ravi TL\)/), { target: { value: 'Target should be 95, not 90.' } })
  fireEvent.click(confirm)
  await waitFor(() => expect(reviewKpi).toHaveBeenCalledWith('k1', 'reject', 'Target should be 95, not 90.', undefined))
})

test('HR fallback rows say why HR approves', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', exception_allowed: true, items: [row({ hr_approves: true })] })
  render(<KpiApprovals />)
  expect(await screen.findByText(/no manager above the proposer: HR approves/)).toBeInTheDocument()
})
