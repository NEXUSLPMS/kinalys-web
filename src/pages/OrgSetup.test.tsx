import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import OrgSetup from './OrgSetup'
import BandProposals from '../components/BandProposals'
import {
  getOrgSetup, saveOrgSettings, setOrgSetupProgress, createDepartment, getPktProcessMembers,
  getBandProposals, decideBandProposal, proposeDepartmentBands, suggestKpiAreas, updateDepartment,
} from '../api/client'

jest.mock('../api/client', () => ({
  getOrgSetup: jest.fn(), saveOrgSettings: jest.fn(), setOrgSetupProgress: jest.fn(),
  createDepartment: jest.fn(), updateDepartment: jest.fn(), createDesignation: jest.fn(), updateDesignation: jest.fn(),
  getPktProcessMembers: jest.fn(), getBandProposals: jest.fn(), decideBandProposal: jest.fn(),
  proposeDepartmentBands: jest.fn(), withdrawBandProposal: jest.fn(), suggestKpiAreas: jest.fn(),
}))
jest.mock('../components/TimezoneSettings', () => () => <div>timezone settings</div>)

const setup = (over: any = {}) => ({
  organisation: { name: 'Acme', timezone: 'Asia/Kolkata' },
  settings: { band_green_min: 85, band_amber_min: 70, cycle_deadline_days: 7, cycle_reopen_days: 7, course_approval_model: 'head',
    midcycle_joiner_policy: 'next_cycle', setup_steps_done: [], setup_completed_at: null },
  steps: ['organisation', 'departments', 'designations', 'bands', 'cycles', 'learning', 'people', 'employees'],
  departments: [{ id: 'd1', name: 'Ops', is_active: true, head_user_id: 'u1', head_name: 'Asha', member_count: 3, methodology: 'general',
    band_green_min: null, band_amber_min: null, pending_proposal: null, kpi_areas: null, kpi_areas_effective: ['contact_centre', 'efficiency'], kpi_areas_auto: true }],
  kpi_catalogue: { domains: { contact_centre: 'Contact centre & CX', efficiency: 'Lean & flow diagnostics', sales_marketing: 'Sales & marketing', hr: 'HR & people' },
    industries: { bpo_cx: 'BPO / CX', bfsi: 'Banking & financial services' } },
  designations: [], counts: { employees: 3, processes: 0 },
  can: { run_wizard: true, edit: true, edit_cycle_policy: true },
  head_candidates: [{ id: 'u1', full_name: 'Asha', role: 'manager', designation_name: null }],
  ...over,
})

beforeEach(() => {
  jest.resetAllMocks()
  ;(getPktProcessMembers as jest.Mock).mockResolvedValue({ employees: [{ id: 'u1', full_name: 'Asha' }] })
  ;(getBandProposals as jest.Mock).mockResolvedValue({ to_decide: [], mine: [] })
})

test('wizard: Done marks the step and moves on; Skip moves on without marking', async () => {
  (getOrgSetup as jest.Mock).mockResolvedValue(setup())
  ;(setOrgSetupProgress as jest.Mock).mockResolvedValue({})
  render(<OrgSetup mode="wizard" />)
  await screen.findByText('Set up your organisation')
  fireEvent.click(screen.getByRole('button', { name: /Done, next/ }))
  await waitFor(() => expect(setOrgSetupProgress).toHaveBeenCalledWith('organisation', true))
  await screen.findByLabelText('Name')
  fireEvent.click(screen.getByRole('button', { name: /Skip for now/ }))
  await waitFor(() => expect(setOrgSetupProgress).toHaveBeenCalledWith('departments', false))
})

test('departments: adds one with its head and KPI areas, pre-filled from the name', async () => {
  (getOrgSetup as jest.Mock).mockResolvedValue(setup())
  ;(createDepartment as jest.Mock).mockResolvedValue({})
  ;(suggestKpiAreas as jest.Mock).mockResolvedValue({ areas: ['sales_marketing'] })
  render(<OrgSetup mode="settings" />)
  fireEvent.click(await screen.findByRole('button', { name: /Departments/ }))
  // The table shows the areas, and when they come from the name.
  expect(screen.getByText(/Contact centre & CX, Lean & flow diagnostics/)).toBeInTheDocument()
  expect(screen.getByText('(from the name)')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sales' } })
  expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
  fireEvent.blur(screen.getByLabelText('Name'))
  await waitFor(() => expect(suggestKpiAreas).toHaveBeenCalledWith('Sales'))
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Sales & marketing' })).toBeChecked())
  fireEvent.click(screen.getByRole('checkbox', { name: 'HR & people' }))
  await waitFor(() => expect(screen.getAllByRole('option', { name: 'Asha' }).length).toBeGreaterThan(0))
  fireEvent.change(screen.getByLabelText('Head (manager or above)'), { target: { value: 'u1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(() => expect(createDepartment).toHaveBeenCalledWith({ name: 'Sales', parent_department_id: null, head_user_id: 'u1', methodology: 'general', kpi_areas: ['sales_marketing', 'hr'] }))
})

test('departments: editing saves the picked KPI areas', async () => {
  (getOrgSetup as jest.Mock).mockResolvedValue(setup())
  ;(updateDepartment as jest.Mock).mockResolvedValue({})
  render(<OrgSetup mode="settings" />)
  fireEvent.click(await screen.findByRole('button', { name: /Departments/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getAllByRole('checkbox', { name: 'Lean & flow diagnostics' }).slice(-1)[0])
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(updateDepartment).toHaveBeenCalledWith('d1', expect.objectContaining({ kpi_areas: ['contact_centre'] })))
})

test('organisation: industries are picked; correcting them later needs a reason (HR may)', async () => {
  (getOrgSetup as jest.Mock).mockResolvedValue(setup())
  ;(saveOrgSettings as jest.Mock).mockResolvedValue({})
  const { unmount } = render(<OrgSetup mode="settings" />)
  fireEvent.click(await screen.findByRole('checkbox', { name: 'BPO / CX' }))
  expect(screen.queryByLabelText(/Reason for the change/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Save industry' }))
  await waitFor(() => expect(saveOrgSettings).toHaveBeenCalledWith({ industries: ['bpo_cx'] }))
  unmount()
  // Already set, HR corrects it: reason required and sent.
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup({ settings: { ...setup().settings, industries: ['bpo_cx'] }, can: { run_wizard: false, edit: true, edit_cycle_policy: false } }))
  render(<OrgSetup mode="settings" />)
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Banking & financial services' }))
  expect(screen.getByRole('button', { name: 'Save industry' })).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/Reason for the change/), { target: { value: 'We also run a lending business line.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save industry' }))
  await waitFor(() => expect(saveOrgSettings).toHaveBeenLastCalledWith({ industries: ['bpo_cx', 'bfsi'], reason: 'We also run a lending business line.' }))
})

test('departments: changing areas that were already picked needs a reason', async () => {
  const d = { ...setup().departments[0], kpi_areas: ['contact_centre'], kpi_areas_effective: ['contact_centre'], kpi_areas_auto: false }
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup({ departments: [d] }))
  ;(updateDepartment as jest.Mock).mockResolvedValue({})
  render(<OrgSetup mode="settings" />)
  fireEvent.click(await screen.findByRole('button', { name: /Departments/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  fireEvent.click(screen.getAllByRole('checkbox', { name: 'HR & people' }).slice(-1)[0])
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Reason for the KPI area change'), { target: { value: 'This team also runs payroll queries.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(updateDepartment).toHaveBeenCalledWith('d1', expect.objectContaining({ kpi_areas: ['contact_centre', 'hr'], reason: 'This team also runs payroll queries.' })))
})

test('bands: green must be above amber; saves both', async () => {
  (getOrgSetup as jest.Mock).mockResolvedValue(setup())
  ;(saveOrgSettings as jest.Mock).mockResolvedValue({})
  render(<OrgSetup mode="settings" />)
  fireEvent.click(await screen.findByRole('button', { name: /Performance bands/ }))
  fireEvent.change(screen.getByLabelText('Green from'), { target: { value: '60' } })
  expect(screen.getByText('Green must be above amber.')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Green from'), { target: { value: '90' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(saveOrgSettings).toHaveBeenCalledWith({ band_green_min: 90, band_amber_min: 70 }))
})

test('cycle rules are read-only for HR admins', async () => {
  (getOrgSetup as jest.Mock).mockResolvedValue(setup({ can: { run_wizard: false, edit: true, edit_cycle_policy: false } }))
  render(<OrgSetup mode="settings" />)
  fireEvent.click(await screen.findByRole('button', { name: /Review cycles/ }))
  expect(screen.getByLabelText(/Submission deadline/)).toBeDisabled()
  expect(screen.getByText('Only the super admin can change these.')).toBeInTheDocument()
})

test('band proposals: approver approves; head proposes', async () => {
  (getBandProposals as jest.Mock).mockResolvedValue({
    to_decide: [{ id: 'p1', department_name: 'Sales', proposed_by_name: 'Ravi', current_green: 85, current_amber: 70, band_green_min: 80, band_amber_min: 60 }],
    mine: [],
  })
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup())
  ;(decideBandProposal as jest.Mock).mockResolvedValue({})
  ;(proposeDepartmentBands as jest.Mock).mockResolvedValue({})
  render(<BandProposals myUserId="u1" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
  await waitFor(() => expect(decideBandProposal).toHaveBeenCalledWith('p1', 'approve'))
  fireEvent.change(await screen.findByLabelText('Green from'), { target: { value: '80' } })
  fireEvent.change(screen.getByLabelText('Amber from'), { target: { value: '65' } })
  const propose = screen.getByRole('button', { name: 'Propose' })
  expect(propose).toBeDisabled()   // no reason yet
  const why = 'The client SLA moved to 80 this quarter, so green should align with the new standard.'
  fireEvent.change(screen.getByLabelText(/Why these bands/), { target: { value: why } })
  expect(propose).toBeEnabled()
  fireEvent.click(propose)
  await waitFor(() => expect(proposeDepartmentBands).toHaveBeenCalledWith('d1', 80, 65, why))
})

test('band proposals: proposing the current bands is blocked with a clear message', async () => {
  (getBandProposals as jest.Mock).mockResolvedValue({ to_decide: [], mine: [] })
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup())   // org 85/70, no department override
  render(<BandProposals myUserId="u1" />)
  fireEvent.change(await screen.findByLabelText(/Why these bands/), { target: { value: 'The client SLA moved this quarter, so green should align with the new standard.' } })
  expect(screen.getByRole('button', { name: 'Propose' })).toBeDisabled()
  expect(screen.getByText(/These are the current bands \(green from 85, amber from 70\)/)).toBeInTheDocument()
})

test('band proposals: the approver sees the head\'s reason and the impact preview', async () => {
  (getBandProposals as jest.Mock).mockResolvedValue({ to_decide: [{ id: 'p1', department_name: 'Sales', proposed_by_name: 'Ravi', current_green: 85, current_amber: 70,
    band_green_min: 80, band_amber_min: 65, proposal_reason: 'Client SLA is 80 for this account.',
    impact: { cycle_name: 'Q2 2026', scored: 11, current: { green: 6, amber: 3, red: 2 }, proposed: { green: 8, amber: 2, red: 1 } } }], mine: [] })
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup({ departments: [] }))
  render(<BandProposals myUserId="u9" />)
  expect(await screen.findByText(/Client SLA is 80 for this account\./)).toBeInTheDocument()
  expect(screen.getByText(/Impact preview .* Q2 2026, 11 people scored/)).toBeInTheDocument()
  expect(screen.getByText('6 green')).toBeInTheDocument()
  expect(screen.getByText('8 green')).toBeInTheDocument()
})

test('band proposals: no closed cycle -> an honest "no scores yet" preview', async () => {
  (getBandProposals as jest.Mock).mockResolvedValue({ to_decide: [{ id: 'p1', department_name: 'Sales', proposed_by_name: 'Ravi', current_green: 85, current_amber: 70,
    band_green_min: 80, band_amber_min: 65, proposal_reason: 'Client SLA is 80 for this account.', impact: null }], mine: [] })
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup({ departments: [] }))
  render(<BandProposals myUserId="u9" />)
  expect(await screen.findByText(/no completed review cycle yet/)).toBeInTheDocument()
})

test('band proposals: approving the last one still shows the confirmation', async () => {
  (getBandProposals as jest.Mock)
    .mockResolvedValueOnce({ to_decide: [{ id: 'p1', department_name: 'Sales', proposed_by_name: 'Ravi', current_green: 85, current_amber: 70, band_green_min: 80, band_amber_min: 60 }], mine: [] })
    .mockResolvedValue({ to_decide: [], mine: [] })
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup({ departments: [] }))
  ;(decideBandProposal as jest.Mock).mockResolvedValue({})
  render(<BandProposals myUserId="u9" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
  expect(await screen.findByText(/Approved\. Ravi has been told; the new bands apply from the next review cycle\./)).toBeInTheDocument()
})

test('band proposals: reject needs a genuine reason, which is sent with the decision', async () => {
  (getBandProposals as jest.Mock)
    .mockResolvedValueOnce({ to_decide: [{ id: 'p1', department_name: 'Sales', proposed_by_name: 'Ravi', current_green: 85, current_amber: 70, band_green_min: 80, band_amber_min: 60 }], mine: [] })
    .mockResolvedValue({ to_decide: [], mine: [] })
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup({ departments: [] }))
  ;(decideBandProposal as jest.Mock).mockResolvedValue({})
  render(<BandProposals myUserId="u9" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
  const box = screen.getByLabelText(/Reason for not approving/)
  const confirm = screen.getByRole('button', { name: 'Confirm reject' })
  expect(confirm).toBeDisabled()
  fireEvent.change(box, { target: { value: 'asdf asdf qwerty zxcv test' } })
  expect(confirm).toBeDisabled()
  expect(screen.getByText(/placeholder text/)).toBeInTheDocument()
  const why = 'Green at 80 is below the client SLA of 85 for this department.'
  fireEvent.change(box, { target: { value: why } })
  expect(confirm).toBeEnabled()
  fireEvent.click(confirm)
  await waitFor(() => expect(decideBandProposal).toHaveBeenCalledWith('p1', 'reject', why))
  expect(await screen.findByText(/Ravi has been told, with your reason/)).toBeInTheDocument()
})

test('band proposals: the head sees why a proposal was not approved', async () => {
  (getBandProposals as jest.Mock).mockResolvedValue({ to_decide: [], mine: [
    { id: 'p2', department_name: 'Ops', band_green_min: 80, band_amber_min: 65, status: 'rejected', decided_by_name: 'Chaitali Wayakule', decision_reason: 'Keep 85 until the client SLA changes.' }] })
  ;(getOrgSetup as jest.Mock).mockResolvedValue(setup({ departments: [] }))
  render(<BandProposals myUserId="u9" />)
  expect(await screen.findByText(/Chaitali Wayakule: Keep 85 until the client SLA changes\./)).toBeInTheDocument()
})

test('band proposals: renders nothing for someone with nothing to do', async () => {
  (getOrgSetup as jest.Mock).mockResolvedValue(setup({ departments: [] }))
  const { container } = render(<BandProposals myUserId="u9" />)
  await waitFor(() => expect(getOrgSetup).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})

test('designations: each shows its level (suggested or ranked); the admin sets it on the L1..L10 ladder', async () => {
  (getOrgSetup as jest.Mock).mockResolvedValue(setup({ designations: [
    { id: 'g1', name: 'Sr. Manager - L&D', is_active: true, member_count: 1, level: 6, level_confirmed: false },
    { id: 'g2', name: 'Learning Partner', is_active: true, member_count: 2, level: null, level_confirmed: false },
  ] }))
  const api = require('../api/client')
  api.updateDesignation.mockResolvedValue({})
  render(<OrgSetup mode="settings" />)
  fireEvent.click(await screen.findByRole('button', { name: /Designations/ }))
  expect(await screen.findByLabelText('Level of Sr. Manager - L&D')).toHaveValue('6')
  expect(screen.getByText(/Suggested/)).toBeInTheDocument()
  expect(screen.getByText('Not ranked yet')).toBeInTheDocument()
  expect(screen.getAllByRole('option', { name: /L0 . Intern/ }).length).toBe(2)
  fireEvent.change(screen.getByLabelText('Level of Learning Partner'), { target: { value: '0' } })
  await waitFor(() => expect(api.updateDesignation).toHaveBeenCalledWith('g2', { level: 0 }))
})
