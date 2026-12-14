import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import BlendUnlocks from './BlendUnlocks'
import { decideBlendUnlock, getBlendUnlocks } from '../api/client'

jest.mock('../api/client', () => ({ getBlendUnlocks: jest.fn(), decideBlendUnlock: jest.fn() }))
beforeEach(() => { jest.resetAllMocks() })

const req = { id: 'u1', manager_name: 'Jaspal Bhati', cycle_name: 'Q1 2027', status: 'requested',
  reason: 'The business added knowledge tests for the whole team this quarter, so they should count in the review.' }

test('HR unlocks a request for one change', async () => {
  (getBlendUnlocks as jest.Mock).mockResolvedValueOnce({ can_decide: true, items: [req] }).mockResolvedValueOnce({ can_decide: true, items: [{ ...req, status: 'open' }] })
  ;(decideBlendUnlock as jest.Mock).mockResolvedValue({ status: 'open' })
  render(<BlendUnlocks />)
  expect(await screen.findByText('Review blend unlock requests')).toBeInTheDocument()
  expect(screen.getByText(/knowledge tests for the whole team/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
  await waitFor(() => expect(decideBlendUnlock).toHaveBeenCalledWith('u1', 'approve'))
  expect(await screen.findByText(/Unlocked for one change. Jaspal Bhati has been told./)).toBeInTheDocument()
})

test('HR declines only with a genuine reason', async () => {
  (getBlendUnlocks as jest.Mock).mockResolvedValue({ can_decide: true, items: [req] })
  ;(decideBlendUnlock as jest.Mock).mockResolvedValue({ status: 'rejected' })
  render(<BlendUnlocks />)
  fireEvent.click(await screen.findByRole('button', { name: 'Decline' }))
  const confirm = screen.getByRole('button', { name: 'Confirm decline' })
  expect(confirm).toBeDisabled()
  const why = 'The business agreed the blend for this quarter at the start; change it for the next quarter instead.'
  fireEvent.change(screen.getByLabelText(/Reason for declining/), { target: { value: why } })
  expect(confirm).toBeEnabled()
  fireEvent.click(confirm)
  await waitFor(() => expect(decideBlendUnlock).toHaveBeenCalledWith('u1', 'reject', why))
})

test('not HR, or nothing waiting: nothing shown', async () => {
  (getBlendUnlocks as jest.Mock).mockResolvedValue({ can_decide: false, items: [{ ...req }] })
  const { container } = render(<BlendUnlocks />)
  await waitFor(() => expect(getBlendUnlocks).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})
