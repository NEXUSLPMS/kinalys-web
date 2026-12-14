import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import Scorecard from './Scorecard'
import { getMyScorecard, getTeamScorecards, getReviewCycles, proposeKpi, decideJoinerKpis, getKpiLibrary, getUserScorecard, getReviewComposition, decideMoveKpis } from '../api/client'

jest.mock('../api/client', () => ({
  getMyScorecard: jest.fn(), updateKpiActual: jest.fn(), getTeamScorecards: jest.fn(), getUserScorecard: jest.fn(),
  getReviewCycles: jest.fn(), proposeKpi: jest.fn(), getReviewComposition: jest.fn(() => Promise.resolve(null)), saveReviewComposition: jest.fn(), logKpiWarningAcknowledged: jest.fn(), decideJoinerKpis: jest.fn(), decideMoveKpis: jest.fn(), getKpiLibrary: jest.fn(), getKpiMoves: jest.fn(),
}))
jest.mock('../components/AdaptiveLearningCard', () => ({ AdaptiveLearningCard: () => null }))
const LIB = {
  domains: { contact_centre: 'Contact centre & CX' },
  organisation: [],
  current: [],
  auto: [{ auto_source: 'pkt_average', name: 'Knowledge test average (PKT)', description: 'Average of the scheduled tests.', metric_type: 'percentage', unit: '%', direction: 'higher', target: 85, amber: 70 }],
  scope: { department: 'Customer Service', areas: ['contact_centre'], auto: true, org_industries: [] },
  rules: { min: 3, max: 5, total_weight: 100 },
  library: [{ id: 'lib-aht', library_key: 'cc_aht', name: 'Average Handle Time (AHT)', description: 'Average time per contact.', formula: '(Talk + hold + ACW) / contacts',
    metric_type: 'numeric', unit: 'sec', direction: 'lower', rag_green_threshold: '360', rag_amber_threshold: '450', domain: 'contact_centre', methodology: 'copc', guardrail_name: 'First Contact Resolution (FCR)' }],
}
beforeEach(() => { jest.resetAllMocks(); (getKpiLibrary as jest.Mock).mockResolvedValue(LIB); (getReviewComposition as jest.Mock).mockResolvedValue(null) })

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

const openTeam = () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [member], cycle_id: 'c1', proposal_window_open: true, proposals_close: '2099-01-09' })
  ;(proposeKpi as jest.Mock).mockResolvedValue({})
}
const fill = (i: number, name: string, target: string, amber: string, weight: string) => {
  fireEvent.change(screen.getByLabelText(`KPI name ${i}`), { target: { value: name } })
  fireEvent.change(screen.getByLabelText(`Target ${i}`), { target: { value: target } })
  fireEvent.change(screen.getByLabelText(`Minimum ${i}`), { target: { value: amber } })
  fireEvent.change(screen.getByLabelText(`Weight ${i}`), { target: { value: weight } })
}

test('manager: proposes 3 to 5 KPIs for a team member at once, weights totalling 100%', async () => {
  openTeam()
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Propose KPI' }))
  expect(await screen.findByText('Propose KPIs for Asha Rao')).toBeInTheDocument()
  await waitFor(() => expect(getKpiLibrary).toHaveBeenCalledWith('u2', 'c1'))
  // Three rows to start (the minimum); the department's areas are named.
  expect(await screen.findByTestId('kpi-row-2')).toBeInTheDocument()
  expect(screen.getByText(/Standard KPIs for/)).toBeInTheDocument()
  fill(1, 'Quality', '90', '80', '40')
  fill(2, 'CSAT', '85', '75', '30')
  fill(3, 'Attendance', '98', '95', '20')
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Quality is the main gap for this role.' } })
  expect(screen.getByTestId('weight-total')).toHaveTextContent('Total weight: 90% of 100%')
  const submit = screen.getByRole('button', { name: 'Submit 3 KPIs' })
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Weight 3'), { target: { value: '30' } })
  expect(submit).toBeEnabled()
  // Up to 5: add a fourth, then the even split keeps 100%.
  fireEvent.click(screen.getByRole('button', { name: '+ Add KPI' }))
  fill(4, 'Schedule adherence', '95', '90', '')
  fireEvent.click(screen.getByRole('button', { name: 'Split weight evenly' }))
  expect(screen.getByTestId('weight-total')).toHaveTextContent('Total weight: 100% of 100%')
  fireEvent.click(screen.getByRole('button', { name: '+ Add KPI' }))
  expect(screen.queryByRole('button', { name: '+ Add KPI' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Remove KPI 5' }))
  fireEvent.click(screen.getByRole('button', { name: 'Submit 4 KPIs' }))
  await waitFor(() => expect(proposeKpi).toHaveBeenCalledTimes(1))
  const sent = (proposeKpi as jest.Mock).mock.calls[0][0]
  expect([sent.user_id, sent.review_cycle_id, sent.notes]).toEqual(['u2', 'c1', 'Quality is the main gap for this role.'])
  expect(sent.kpis.map((k: any) => [k.name, k.weight_pct, k.rag_green_threshold, k.rag_amber_threshold])).toEqual(
    [['Quality', 25, 90, 80], ['CSAT', 25, 85, 75], ['Attendance', 25, 98, 95], ['Schedule adherence', 25, 95, 90]])
  expect(sent.kpis[0].template_id).toBeUndefined()
})

test('manager: a standard KPI fills its row (lower is better), shows formula and guardrail, and sends the template; existing KPIs count', async () => {
  openTeam()
  ;(getKpiLibrary as jest.Mock).mockResolvedValue({ ...LIB, current: [{ id: 'k1', name: 'Quality', weight_pct: 50, status: 'live' }, { id: 'k2', name: 'CSAT', weight_pct: 30, status: 'pending_manager' }] })
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Propose KPI' }))
  // Two already there: one row to reach the minimum of 3; 80% already taken.
  expect(await screen.findByText(/Already proposed or approved/)).toBeInTheDocument()
  expect(screen.queryByTestId('kpi-row-1')).toBeNull()
  fireEvent.change(screen.getByLabelText('Standard KPI 1'), { target: { value: 'lib-aht' } })
  expect(screen.getByDisplayValue('Average Handle Time (AHT)')).toBeInTheDocument()
  expect(screen.getByText(/Watch with:/)).toBeInTheDocument()
  expect(screen.getByText(/are suggestions/)).toBeInTheDocument()
  expect(screen.getByText(/Lower is better/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Split weight evenly' }))
  expect(screen.getByTestId('weight-total')).toHaveTextContent('Total weight: 100% of 100% (incl. 80% already proposed or approved)')
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Handle time is above plan.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit 1 KPI' }))
  await waitFor(() => expect(proposeKpi).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u2', kpis: [expect.objectContaining({
    name: 'Average Handle Time (AHT)', template_id: 'lib-aht', target_value: 360, rag_green_threshold: 360, rag_amber_threshold: 450, unit: 'sec', metric_type: 'numeric', weight_pct: 20 })] })))
})

test('manager: a department with no KPI areas gets no standard KPIs, with who fixes it', async () => {
  openTeam()
  ;(getKpiLibrary as jest.Mock).mockResolvedValue({ ...LIB, library: [], domains: {}, scope: { department: 'Team Alpha', areas: [], auto: true, org_industries: [] } })
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Propose KPI' }))
  expect(await screen.findByText(/so there are no standard KPIs to choose from/)).toBeInTheDocument()
  // Only the KPIs Kinalys measures itself (offered to every department) remain.
  expect(screen.queryByRole('option', { name: 'Average Handle Time (AHT)' })).toBeNull()
  expect(screen.getAllByRole('option', { name: 'Knowledge test average (PKT)' }).length).toBeGreaterThan(0)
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
  expect(await screen.findByText(/New joiner: propose by 20 Dec 2026, approval within 2 days/)).toBeInTheDocument()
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

test('team member detail: weights, targets and actuals in natural units (15%, 60 sec, 95%)', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [member], cycle_id: 'c1', proposal_window_open: false })
  ;(getUserScorecard as jest.Mock).mockResolvedValue({ user: { full_name: 'Asha Rao' }, cycle, kpis: [
    { id: 'k1', name: 'After-Contact Work Time', status: 'live', weight_pct: '15.00', target_value: '60.00', actual_value: null, metric_type: 'numeric', unit: 'sec', score: null, rag_status: null },
    { id: 'k2', name: 'Client Satisfaction', status: 'live', weight_pct: '30.00', target_value: '95.00', actual_value: '92.5', metric_type: 'percentage', unit: '%', score: null, rag_status: null },
  ] })
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'View' }))
  expect(await screen.findByText('60 sec')).toBeInTheDocument()
  expect(screen.getByText('15%')).toBeInTheDocument()
  expect(screen.getByText('95%')).toBeInTheDocument()
  expect(screen.getByText('92.5%')).toBeInTheDocument()
  expect(screen.queryByText('60.00')).toBeNull()
})

test('propose: a KPI measured by Kinalys (PKT average) is picked like any other and sent with its source', async () => {
  openTeam()
  ;(getKpiLibrary as jest.Mock).mockResolvedValue({ ...LIB, current: [{ id: 'k1', name: 'Quality', weight_pct: 50, status: 'live' }, { id: 'k2', name: 'CSAT', weight_pct: 30, status: 'live' }] })
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Propose KPI' }))
  fireEvent.change(await screen.findByLabelText('Standard KPI 1'), { target: { value: 'auto:pkt_average' } })
  expect((screen.getByLabelText('KPI name 1') as HTMLInputElement).value).toBe('Knowledge test average (PKT)')
  expect(screen.getByText(/Filled in by Kinalys/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Split weight evenly' }))
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Knowledge gaps on the new process.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit 1 KPI' }))
  await waitFor(() => expect(proposeKpi).toHaveBeenCalledWith(expect.objectContaining({ kpis: [expect.objectContaining({
    auto_source: 'pkt_average', name: 'Knowledge test average (PKT)', rag_green_threshold: 85, rag_amber_threshold: 70, unit: '%', weight_pct: 20 })] })))
  expect((proposeKpi as jest.Mock).mock.calls[0][0].kpis[0].template_id).toBeUndefined()
})

test('manager: someone moved from another process shows the move and the now / next-quarter decision', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, kpis: [], scorecard: null, calculated_score: null, proposal_window_open: false })
  ;(getTeamScorecards as jest.Mock).mockResolvedValue({ team: [{ ...member, live_kpis: 0, ended_kpis: 3, move: { move_id: 'mv1', moved_on: '2026-12-10', decide_by: '2026-12-20', choice: null, deciding: true, can_propose_now: true, from_manager_name: 'Ravi' } }],
    cycle_id: 'c1', proposal_window_open: false, proposal_exception_allowed: false })
  ;(decideMoveKpis as jest.Mock).mockResolvedValue({})
  render(<Scorecard />)
  fireEvent.click(await screen.findByRole('button', { name: /Team/ }))
  expect(await screen.findByTestId('move-u2')).toHaveTextContent('Moved to your team on 10 Dec 2026 from Ravi; previous KPIs ended')
  expect(screen.getByText('3 ended')).toBeInTheDocument()   // not counted as live
  // Proposals are open for them until the decision date even though the window has closed.
  expect(screen.getByRole('button', { name: 'Propose KPI' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'From next quarter' }))
  await waitFor(() => expect(decideMoveKpis).toHaveBeenCalledWith('mv1', 'next_quarter'))
})

test('my scorecard: a KPI that ended with a move is read-only and says so', async () => {
  (getReviewCycles as jest.Mock).mockResolvedValue({ cycles: [cycle] })
  ;(getMyScorecard as jest.Mock).mockResolvedValue({ cycle, scorecard: null, calculated_score: 90, proposal_window_open: false, live_kpi_count: 1, total_kpi_count: 1,
    kpis: [{ id: 'k1', name: 'Old quality', status: 'live', weight_pct: '100', target_value: '90', actual_value: '92', score: '100', rag_status: 'green', metric_type: 'percentage', unit: '%', source: 'manager_proposed', segment: 1, segment_end: '2026-12-10' }] })
  ;(getTeamScorecards as jest.Mock).mockRejectedValue(new Error('forbidden'))
  render(<Scorecard />)
  expect(await screen.findByText('Ended 10 Dec 2026')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
})
