import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ReviewBlend, { ReviewBreakdown } from './ReviewBlend'
import { getReviewComposition, requestBlendUnlock, saveReviewComposition } from '../api/client'

jest.mock('../api/client', () => ({ getReviewComposition: jest.fn(), saveReviewComposition: jest.fn(), requestBlendUnlock: jest.fn() }))
beforeEach(() => { jest.resetAllMocks() })

const st = (o: any = {}) => ({ cycle_id: 'c1', cycle_name: 'Q1 2027', mine: null, inherited: null, locked: false, can_set: true, reason: null, ...o })

test('manager sets 80% KPIs + 10% PKT + 10% learning hours (target above minimum), totals 100%', async () => {
  (getReviewComposition as jest.Mock).mockResolvedValue(st())
  ;(saveReviewComposition as jest.Mock).mockResolvedValue({ composition: { kpi_weight: 80, pkt_weight: 10, learning_weight: 10, show_pkt: true, show_learning: true, learning_target: 8, learning_minimum: 5 } })
  render(<ReviewBlend cycleId="c1" />)
  expect(await screen.findByText('How your team is reviewed in Q1 2027')).toBeInTheDocument()
  expect(screen.getByText(/KPIs only \(100%\)/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Set it' }))
  fireEvent.change(screen.getByLabelText('KPIs %'), { target: { value: '80' } })
  fireEvent.change(screen.getByLabelText('Knowledge tests %'), { target: { value: '10' } })
  expect(screen.getByTestId('rb-total')).toHaveTextContent('Total 90% of 100%')
  fireEvent.change(screen.getByLabelText('Learning hours %'), { target: { value: '10' } })
  const save = screen.getByRole('button', { name: 'Save' })
  expect(save).toBeDisabled()   // learning limits missing
  fireEvent.change(screen.getByLabelText(/Learning target/), { target: { value: '8' } })
  fireEvent.change(screen.getByLabelText(/Minimum, hrs/), { target: { value: '5' } })
  expect(save).toBeEnabled()
  fireEvent.click(save)
  await waitFor(() => expect(saveReviewComposition).toHaveBeenCalledWith({ cycle_id: 'c1', kpi_weight: 80, pkt_weight: 10, learning_weight: 10, show_pkt: false, show_learning: false, learning_target: 8, learning_minimum: 5 }))
  expect(await screen.findByText(/KPIs 80% \+ PKT 10% \+ learning hours 10%/)).toBeInTheDocument()
})

test('set by a more senior manager, or locked: shown, not editable', async () => {
  (getReviewComposition as jest.Mock).mockResolvedValue(st({ can_set: false, inherited: { kpi_weight: 90, pkt_weight: 10, learning_weight: 0, show_pkt: true, show_learning: false, manager_name: 'Chaitali' },
    reason: 'Chaitali has set how this team is reviewed for Q1 2027.' }))
  render(<ReviewBlend cycleId="c1" />)
  expect(await screen.findByText(/KPIs 90% \+ PKT 10% · set by Chaitali/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Set it|Change/ })).toBeNull()
})

test('locked with no blend set: still shown to the manager as KPIs only, with the reason, not editable', async () => {
  (getReviewComposition as jest.Mock).mockResolvedValue(st({ can_set: false, locked: true, applies: true, reason: 'Locked: a KPI in your team is already live for Q1 2027.' }))
  render(<ReviewBlend cycleId="c1" />)
  expect(await screen.findByText('How your team is reviewed in Q1 2027')).toBeInTheDocument()
  expect(screen.getByText(/KPIs only \(100%\) · Locked: a KPI in your team is already live/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Set it|Change/ })).toBeNull()
})

test('locked: the manager asks HR to unlock it with a genuine reason, then sees it waiting', async () => {
  (getReviewComposition as jest.Mock)
    .mockResolvedValueOnce(st({ can_set: false, locked: true, applies: true, can_request_unlock: true, reason: 'Locked: a KPI in your team is already live for Q1 2027.' }))
    .mockResolvedValueOnce(st({ can_set: false, locked: true, applies: true, can_request_unlock: false, unlock: { id: 'u1', status: 'requested', decision_reason: null, decided_by_name: null },
      reason: 'Locked: a KPI in your team is already live for Q1 2027.' }))
  ;(requestBlendUnlock as jest.Mock).mockResolvedValue({ request: { id: 'u1' } })
  render(<ReviewBlend cycleId="c1" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Ask HR to unlock' }))
  const send = screen.getByRole('button', { name: 'Send to HR' })
  fireEvent.change(screen.getByLabelText(/Why the blend must change/), { target: { value: 'pls' } })
  expect(send).toBeDisabled()
  const why = 'The business added knowledge tests for the whole team this quarter, so they should count in the review.'
  fireEvent.change(screen.getByLabelText(/Why the blend must change/), { target: { value: why } })
  expect(send).toBeEnabled()
  fireEvent.click(send)
  await waitFor(() => expect(requestBlendUnlock).toHaveBeenCalledWith('c1', why))
  expect(await screen.findByText(/waiting for their decision/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ask HR to unlock' })).toBeNull()
})

test('unlocked by HR: editable once; declined: the reason is shown', async () => {
  (getReviewComposition as jest.Mock).mockResolvedValue(st({ can_set: true, applies: true, unlock: { id: 'u1', status: 'open', decision_reason: null, decided_by_name: 'Chaitali' } }))
  const { unmount } = render(<ReviewBlend cycleId="c1" />)
  expect(await screen.findByText(/Chaitali unlocked it for one change/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Set it' })).toBeInTheDocument()
  unmount()
  ;(getReviewComposition as jest.Mock).mockResolvedValue(st({ can_set: false, locked: true, applies: true, unlock: { id: 'u1', status: 'rejected', decision_reason: 'Agreed at the start of the quarter; change it next quarter.', decided_by_name: 'Chaitali' },
    reason: 'Locked: a KPI in your team is already live for Q1 2027.' }))
  render(<ReviewBlend cycleId="c1" />)
  expect(await screen.findByText(/Chaitali did not unlock it: Agreed at the start of the quarter/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Set it|Ask HR/ })).toBeNull()
})

test('nobody reports to you: nothing shown', async () => {
  (getReviewComposition as jest.Mock).mockResolvedValue(st({ can_set: false, applies: false, reason: 'Nobody reports to you.' }))
  const { container } = render(<ReviewBlend cycleId="c1" />)
  await waitFor(() => expect(getReviewComposition).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})

test('breakdown: each part with its weight, evidence-only parts marked, missed tests shown', () => {
  render(<ReviewBreakdown review={{ score: 85.5, kpi_score: 90, set_by: 'Jaspal', parts: [
    { part: 'kpi', weight: 80, evidence: false, value: 90, unit: null, score: 90 },
    { part: 'pkt', weight: 10, evidence: false, value: 35, unit: '%', score: 35, tests: 2, missed: 1 },
    { part: 'learning', weight: 0, evidence: true, value: 8, unit: 'hrs', score: 100, target: 8, minimum: 5 },
  ] }} />)
  expect(screen.getByText('Review score 85.5%')).toBeInTheDocument()
  expect(screen.getByText(/set by Jaspal/)).toBeInTheDocument()
  expect(screen.getByText(/2 tests, 1 missed/)).toBeInTheDocument()
  expect(screen.getByText(/\(shown, not scored\)/)).toBeInTheDocument()
  expect(screen.getByText('8 hrs')).toBeInTheDocument()
})
