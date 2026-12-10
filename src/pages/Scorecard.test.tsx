import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import Scorecard from './Scorecard'
import { getMyScorecard, getTeamScorecards, getReviewCycles, proposeKpi, decideJoinerKpis } from '../api/client'

jest.mock('../api/client', () => ({
  getMyScorecard: jest.fn(), updateKpiActual: jest.fn(), getTeamScorecards: jest.fn(), getUserScorecard: jest.fn(),
  getReviewCycles: jest.fn(), proposeKpi: jest.fn(), logKpiWarningAcknowledged: jest.fn(), decideJoinerKpis: jest.fn(),
}))
jest.mock('../components/AdaptiveLearningCard', () => ({ AdaptiveLearningCard: () => null }))
beforeEach(() => { jest.resetAllMocks() })

const cycle = { id: 'c1', name: 'Q4 2026', status: 'active', start_date: '2026-10-01', end_date: '2026-12-31' }
const member = { id: 'u2', full_name: 'Asha Rao', can_propose: true, is_direct_report: true, calculated_score: null, green_kpis: 0, amber_kpis: 0, red_kpis: 0, live_kpis: 0, pending_manager: 0, pending_hr: 0 }

test('HR after the window: the banner offers the exception', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null,
    proposal_window_open: false, proposal_exception_allowed: true, proposals_close: '2026-10-09' })
  ;(getTeamScorecards as jest.Mock).mockRejectedValue(new Error('forbidden'))
  render(<Scorecard />)
  expect(await screen.findByText('KPI proposals closed on 2026-10-09')).toBeInTheDocument()
  expect(screen.getByText(/As HR you can still add one as an exception/)).toBeInTheDocument()
})

test('manager: proposes a KPI for a team member while the window is open', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [member], cycle_id: 'c1', proposal_window_open: true, proposals_close: '2099-01-09' })
  ;(proposeKpi as jest.Mock).mockResolvedValue({})
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Propose KPI' }))
  expect(screen.getByText(/goes to your manager for approval/)).toBeInTheDocument()
  fireEvent.change(screen.getByPlaceholderText('e.g. Customer Retention Rate'), { target: { value: 'Quality' } })
  const inputs = screen.getAllByRole('spinbutton')
  fireEvent.change(inputs[inputs.length - 1], { target: { value: '90' } })
  fireEvent.change(screen.getByPlaceholderText(/Why should this KPI be added/), { target: { value: 'Quality is the main gap for this role.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit Proposal' }))
  await waitFor(() => expect(proposeKpi).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u2', review_cycle_id: 'c1', name: 'Quality' })))
})

test('manager: no Propose KPI for the team once the window has closed', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [member], cycle_id: 'c1', proposal_window_open: false, proposal_exception_allowed: false })
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Propose KPI' })).toBeNull()
})

test('manager: no Propose KPI for someone who is not a direct report', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [{ ...member, can_propose: false, is_direct_report: false }], cycle_id: 'c1', proposal_window_open: true, proposals_close: '2099-01-09' })
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Propose KPI' })).toBeNull()
})

const joiner = (o: any = {}) => ({ joined_on: '2026-12-10', decide_by: '2026-12-20', choice: null, deciding: true, can_propose_now: true, ...o })

test('manager: a new joiner shows the decision; "From next quarter" records it', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [{ ...member, joiner: joiner() }], cycle_id: 'c1', proposal_window_open: false, proposal_exception_allowed: false })
  ;(decideJoinerKpis as jest.Mock).mockResolvedValue({})
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  expect(await screen.findByText(/New joiner \(joined 10 Dec 2026\)/)).toBeInTheDocument()
  expect(screen.getByText(/decide by 20 Dec 2026/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'From next quarter' }))
  await waitFor(() => expect(decideJoinerKpis).toHaveBeenCalledWith('u2', 'next_quarter'))
})

test('manager: "KPIs this quarter" for a joiner allows Propose after the window, with the dates', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [{ ...member, joiner: joiner({ choice: 'now', deciding: false }) }], cycle_id: 'c1', proposal_window_open: false, proposal_exception_allowed: false })
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  expect(await screen.findByText(/KPIs this quarter/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Propose KPI' }))
  expect(screen.getByText(/new joiner: propose by 20 Dec 2026, approval within 2 days/)).toBeInTheDocument()
})

test('manager: a joiner on next quarter has no Propose', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [{ ...member, can_propose: false, joiner: joiner({ choice: 'next_quarter', deciding: false, can_propose_now: false }) }], cycle_id: 'c1', proposal_window_open: false })
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  expect(await screen.findByText(/KPIs from next quarter/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Propose KPI' })).toBeNull()
})
