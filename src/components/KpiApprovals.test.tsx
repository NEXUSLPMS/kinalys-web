import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import KpiApprovals from './KpiApprovals'
import { getKpiApprovals, decideKpiSet } from '../api/client'

jest.mock('../api/client', () => ({ getKpiApprovals: jest.fn(), decideKpiSet: jest.fn() }))
beforeEach(() => { jest.resetAllMocks() })

const row = (o: any = {}) => ({ id: 'k1', name: 'Quality', weight_pct: '40.00', target_value: 90, rag_green_threshold: '90', rag_amber_threshold: '80', unit: '%',
  user_id: 'u1', user_name: 'Asha Rao', review_cycle_id: 'c1', cycle_name: 'Q1 2027', proposed_by_name: 'Ravi TL',
  proposal_reason: 'Quality is the main gap from the last review.', closes_on: '2027-01-11', window_open: true, ...o })
const set3 = (o: any = {}) => [row(o), row({ id: 'k2', name: 'AHT', weight_pct: '30.00', rag_green_threshold: '360', rag_amber_threshold: '450', unit: 'sec', ...o }), row({ id: 'k3', name: 'CSAT', weight_pct: '30.00', ...o })]

test('approver: one card per person with the whole set; approves all at once', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', exception_allowed: false, items: [...set3(), row({ id: 'k9', user_id: 'u2', user_name: 'Rohit K', name: 'NPS', weight_pct: '100.00' })], sets: [] })
  ;(decideKpiSet as jest.Mock).mockResolvedValue({})
  render(<KpiApprovals />)
  expect(await screen.findByTestId('set-u1')).toBeInTheDocument()
  expect(screen.getByTestId('set-u2')).toBeInTheDocument()
  expect(screen.getAllByText(/Quality is the main gap/)).toHaveLength(2)
  expect(screen.getByTestId('set-total-u1')).toHaveTextContent('3 KPIs, total weight 100%')
  expect(screen.getByText('360 sec')).toBeInTheDocument()
  expect(screen.getAllByText('90%').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Lower')).toHaveLength(1)
  // One KPI at 100% is not a set (3-5): approve disabled.
  expect(screen.getByRole('button', { name: 'Approve all 1' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Approve all 3' }))
  fireEvent.click(screen.getByRole('button', { name: "Confirm: approve Asha Rao's 3 KPIs" }))
  await waitFor(() => expect(decideKpiSet).toHaveBeenCalledWith('u1', 'c1', 'approve', undefined, undefined))
})

test('already-approved KPIs count towards the set and show as such', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', items: [row({ weight_pct: '50.00' }), row({ id: 'k2', name: 'AHT', weight_pct: '20.00' })],
    sets: [{ user_id: 'u1', review_cycle_id: 'c1', decided: [{ name: 'Attendance', weight_pct: 30, status: 'live' }] }] })
  render(<KpiApprovals />)
  expect(await screen.findByText('(already live)')).toBeInTheDocument()
  expect(screen.getByTestId('set-total-u1')).toHaveTextContent('3 KPIs, total weight 100%')
  expect(screen.getByRole('button', { name: 'Approve all 2' })).toBeEnabled()
})

test('reject all needs a real reason, shown to the proposer', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', items: set3(), sets: [] })
  ;(decideKpiSet as jest.Mock).mockResolvedValue({})
  render(<KpiApprovals />)
  fireEvent.click(await screen.findByRole('button', { name: 'Reject all' }))
  const confirm = screen.getByRole('button', { name: "Confirm: reject Asha Rao's KPIs" })
  fireEvent.change(screen.getByLabelText(/What should change \(shown to Ravi TL\)/), { target: { value: 'Too short' } })
  expect(confirm).toBeDisabled()
  const why = 'AHT target should be 330 sec to match the new client SLA.'
  fireEvent.change(screen.getByLabelText(/What should change/), { target: { value: why } })
  fireEvent.click(confirm)
  await waitFor(() => expect(decideKpiSet).toHaveBeenCalledWith('u1', 'c1', 'reject', why, undefined))
})

test('manager: after the window the actions are gone and it says to ask HR', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', exception_allowed: false, items: set3({ window_open: false }), sets: [] })
  render(<KpiApprovals />)
  expect(await screen.findByText(/Closed 11 Jan 2027: ask HR/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Approve all/ })).toBeNull()
})

test('HR: an overdue set needs an exception reason before confirming', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', exception_allowed: true, items: set3({ window_open: false, as_exception: true }), sets: [] })
  ;(decideKpiSet as jest.Mock).mockResolvedValue({})
  render(<KpiApprovals />)
  fireEvent.click(await screen.findByRole('button', { name: 'Approve all 3' }))
  const confirm = screen.getByRole('button', { name: "Confirm: approve Asha Rao's 3 KPIs" })
  expect(confirm).toBeDisabled()
  const why = 'New joiner moved into the team after the cutoff; the KPI is mandatory for the role.'
  fireEvent.change(screen.getByLabelText(/Reason for this exception/), { target: { value: why } })
  fireEvent.click(confirm)
  await waitFor(() => expect(decideKpiSet).toHaveBeenCalledWith('u1', 'c1', 'approve', undefined, why))
})

test('renders nothing when there is nothing to approve', async () => {
  (getKpiApprovals as jest.Mock).mockResolvedValue({ step: 'approval', items: [] })
  const { container } = render(<KpiApprovals />)
  await waitFor(() => expect(getKpiApprovals).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})
