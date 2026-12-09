import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ReopenRequests from './ReopenRequests'
import { getReopenOptions, getReopenRequests, requestReopen, decideReopen } from '../api/client'

jest.mock('../api/client', () => ({ getReopenOptions: jest.fn(), getReopenRequests: jest.fn(), requestReopen: jest.fn(), decideReopen: jest.fn() }))
beforeEach(() => { jest.resetAllMocks() })

const WHY = 'The quality audit results arrived after the deadline, so the KPI actual is missing.'

test('manager: request needs cycle, team member and a genuine reason', async () => {
  (getReopenOptions as jest.Mock).mockResolvedValue({ cycles: [{ id: 'c1', name: 'Q2 2026' }], reports: [{ id: 'u2', full_name: 'Asha Rao' }] })
  ;(getReopenRequests as jest.Mock).mockResolvedValue({ items: [], can_decide: false })
  ;(requestReopen as jest.Mock).mockResolvedValue({})
  render(<ReopenRequests />)
  const send = await screen.findByRole('button', { name: 'Request reopen' })
  expect(send).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Cycle'), { target: { value: 'c1' } })
  fireEvent.change(screen.getByLabelText('Team member'), { target: { value: 'u2' } })
  fireEvent.change(screen.getByLabelText(/What needs correcting/), { target: { value: 'asdf asdf qwerty zxcv' } })
  expect(send).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/What needs correcting/), { target: { value: WHY } })
  expect(send).toBeEnabled()
  fireEvent.click(send)
  await waitFor(() => expect(requestReopen).toHaveBeenCalledWith('c1', 'u2', 'missing_data', WHY))
  expect(await screen.findByText('Sent to HR.')).toBeInTheDocument()
})

test('HR: sees the reason; opens it; declining needs a genuine reason', async () => {
  (getReopenOptions as jest.Mock).mockResolvedValue({ cycles: [], reports: [] })
  ;(getReopenRequests as jest.Mock).mockResolvedValue({ can_decide: true, items: [
    { id: 'r1', status: 'requested', employee_name: 'Asha Rao', cycle_name: 'Q2 2026', requested_by_name: 'Jaspal Bhati', reason_category: 'missing_data', reason: WHY },
    { id: 'r2', status: 'open', employee_name: 'Ravi K', cycle_name: 'Q1 2026', closes_on: '2026-12-16' },
  ] })
  ;(decideReopen as jest.Mock).mockResolvedValue({})
  render(<ReopenRequests />)
  expect(await screen.findByText(/quality audit results arrived/)).toBeInTheDocument()
  expect(screen.getByText(/Ravi K, Q1 2026: open until the end of 15 Dec 2026/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
  const confirm = screen.getByRole('button', { name: 'Confirm decline' })
  expect(confirm).toBeDisabled()
  const why = 'The audit result is already reflected in the quality KPI for this cycle.'
  fireEvent.change(screen.getByLabelText(/Reason for declining/), { target: { value: why } })
  fireEvent.click(confirm)
  await waitFor(() => expect(decideReopen).toHaveBeenCalledWith('r1', 'reject', why))
})

test('manager: sees the status of their requests, with HR\'s reason when declined', async () => {
  (getReopenOptions as jest.Mock).mockResolvedValue({ cycles: [], reports: [] })
  ;(getReopenRequests as jest.Mock).mockResolvedValue({ can_decide: false, items: [
    { id: 'r1', status: 'rejected', employee_name: 'Asha Rao', cycle_name: 'Q2 2026', decided_by_name: 'HR Admin', decision_reason: 'Already reflected in the quality KPI.' },
    { id: 'r2', status: 'open', employee_name: 'Ravi K', cycle_name: 'Q1 2026', closes_on: '2026-12-16' },
  ] })
  render(<ReopenRequests />)
  expect(await screen.findByText('declined')).toBeInTheDocument()
  expect(screen.getByText(/HR Admin: Already reflected/)).toBeInTheDocument()
  expect(screen.getByText(/open until the end of 15 Dec 2026/)).toBeInTheDocument()
})

test('renders nothing for someone with nothing to do', async () => {
  (getReopenOptions as jest.Mock).mockResolvedValue({ cycles: [{ id: 'c1', name: 'Q2' }], reports: [] })
  ;(getReopenRequests as jest.Mock).mockResolvedValue({ items: [], can_decide: false })
  const { container } = render(<ReopenRequests />)
  await waitFor(() => expect(getReopenRequests).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})
