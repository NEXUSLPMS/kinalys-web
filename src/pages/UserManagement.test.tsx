import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import UserManagement from './UserManagement'
import * as client from '../api/client'

jest.mock('../api/client')
jest.mock('../contexts/ViewAs', () => ({ useViewAs: () => ({ isViewAs: false, enter: jest.fn() }) }))

const me = { id: 'u1', email: 's@x.io', full_name: 'Sanmeet', role: 'super_admin', employment_status: 'active',
  department_name: null, department_id: null, designation_name: null, designation_id: null, manager_name: null, manager_id: null,
  hris_external_id: null, hris_sync_source: null, created_at: '2026-01-01', has_login: true, is_learning_team: false }

beforeEach(() => {
  const c = client as any
  for (const k of Object.keys(c)) if (typeof c[k] === 'function' && c[k].mockResolvedValue) c[k].mockResolvedValue({})
  c.getManagedUsers?.mockResolvedValue({ users: [me], total: 1 })
  c.getDepartments?.mockResolvedValue({ departments: [] })
  c.getDesignations?.mockResolvedValue({ designations: [] })
  c.updateManagedUser.mockResolvedValue({ user: me })
})

test('editing a super admin shows the real role and sends only what changed', async () => {
  render(<UserManagement />)
  fireEvent.click(await screen.findByText(/Edit/))
  expect((screen.getByDisplayValue('super admin') as HTMLSelectElement).value).toBe('super_admin')
  expect(screen.getByText(/e.g. an HR admin or the super admin/)).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText(/Save Changes/))
  await waitFor(() => expect(client.updateManagedUser).toHaveBeenCalledWith('u1', { is_learning_team: true }))
})

test('someone in a learning department is told the tick is not needed', async () => {
  const c = client as any
  c.getManagedUsers.mockResolvedValue({ users: [{ ...me, role: 'individual_contributor', department_id: 'd1', department_name: 'Training & Development' }], total: 1 })
  c.getDepartments.mockResolvedValue({ departments: [{ id: 'd1', name: 'Training & Development', is_learning_team: true }] })
  render(<UserManagement />)
  fireEvent.click(await screen.findByText(/Edit/))
  expect(await screen.findByText(/Not needed: Training & Development is a learning department/)).toBeTruthy()
})

describe('moving someone to another department (14 Dec 2026)', () => {
  const ananya = { ...me, id: 'a1', full_name: 'Ananya Deshpande', role: 'individual_contributor', department_id: 'cs', department_name: 'Customer Service',
    manager_id: 'jb', manager_name: 'Jaspal Bhati' }
  const depts = [{ id: 'cs', name: 'Customer Service' }, { id: 'sales', name: 'Sales' }, { id: 'ops', name: 'Operations' }]
  const managers = [
    { id: 'jb', full_name: 'Jaspal Bhati', role: 'manager', department_id: 'cs', department_name: 'Customer Service' },
    { id: 's1', full_name: 'Rahul Mehta', role: 'manager', department_id: 'sales', department_name: 'Sales' },
    { id: 's2', full_name: 'Priya Nair', role: 'manager', department_id: 'sales', department_name: 'Sales' },
    { id: 'o1', full_name: 'Omar Khan', role: 'manager', department_id: 'ops', department_name: 'Operations' },
  ]
  beforeEach(() => {
    const c = client as any
    c.getManagedUsers.mockResolvedValue({ users: [ananya], total: 1 })
    c.getDepartments.mockResolvedValue({ departments: depts })
    c.getManagerOptions.mockResolvedValue({ managers, heads: [{ department_id: 'sales', head_user_id: 's2' }] })
  })

  test('the head of the new department is suggested; the move is explained; department + manager are sent', async () => {
    (client as any).updateManagedUser.mockResolvedValue({ user: ananya, move: { kind: 'cross_process', kpis_ended: 1, future_kpis_closed: 1, next_cycle_name: 'Q1 2027', decide_by: '2026-12-24', manager_id: 's2' },
      open_decision: { decide_by: '2026-12-24', cycle_name: 'Q4 2026' } })
    render(<UserManagement />)
    fireEvent.click(await screen.findByText(/Edit/))
    await waitFor(() => expect(client.getManagerOptions).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'sales' } })
    expect((screen.getByLabelText('Reports to') as HTMLSelectElement).value).toBe('s2')
    expect(screen.getByText(/Priya Nair suggested \(head of Sales\)/)).toBeTruthy()
    expect(screen.getByTestId('move-warning').textContent).toMatch(/live KPIs for this quarter end today/)
    fireEvent.click(screen.getByText(/Save Changes/))
    await waitFor(() => expect(client.updateManagedUser).toHaveBeenCalledWith('a1', { department_id: 'sales', manager_id: 's2' }))
    expect(await screen.findByText(/Ananya Deshpande moved to Priya Nair's team. 1 live KPI ended today. 1 KPI already set for Q1 2027 closed; Priya Nair sets new ones in the usual window. Priya Nair has been told and decides by .*: new KPIs for Q4 2026 now/)).toBeTruthy()
  })

  test('several managers and no head: HR must choose before saving', async () => {
    (client as any).getManagerOptions.mockResolvedValue({ managers, heads: [] })
    render(<UserManagement />)
    fireEvent.click(await screen.findByText(/Edit/))
    await waitFor(() => expect(client.getManagerOptions).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'sales' } })
    expect((screen.getByLabelText('Reports to') as HTMLSelectElement).value).toBe('')
    expect(screen.getByText(/Sales has 2 managers: choose who Ananya Deshpande reports to/)).toBeTruthy()
    const save = screen.getByText(/Save Changes/).closest('button')!
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Reports to'), { target: { value: 's1' } })
    expect(save).toBeEnabled()
  })

  test('one manager in the department: chosen for HR; the API message is shown in the form', async () => {
    (client as any).getManagerOptions.mockResolvedValue({ managers, heads: [] })
    ;(client as any).updateManagedUser.mockRejectedValue({ response: { data: { message: 'That person reports to them; choose someone above them.' } } })
    render(<UserManagement />)
    fireEvent.click(await screen.findByText(/Edit/))
    await waitFor(() => expect(client.getManagerOptions).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'ops' } })
    expect((screen.getByLabelText('Reports to') as HTMLSelectElement).value).toBe('o1')
    fireEvent.click(screen.getByText(/Save Changes/))
    expect(await screen.findByRole('alert')).toHaveTextContent('That person reports to them')
  })
})

test('a manager-only change that hands over an open decision says so (not "KPIs carry over")', async () => {
  const c = client as any
  const ananya = { ...me, id: 'a1', full_name: 'Ananya Deshpande', role: 'individual_contributor', department_id: 'sales', department_name: 'Sales', manager_id: 'jb', manager_name: 'Jaspal Bhati' }
  c.getManagedUsers.mockResolvedValue({ users: [ananya], total: 1 })
  c.getDepartments.mockResolvedValue({ departments: [{ id: 'sales', name: 'Sales' }] })
  c.getManagerOptions.mockResolvedValue({ managers: [{ id: 'jb', full_name: 'Jaspal Bhati', role: 'manager', department_id: 'cs', department_name: 'Customer Service' }, { id: 'pk', full_name: 'Prerna Kaur', role: 'manager', department_id: 'sales', department_name: 'Sales' }], heads: [] })
  c.updateManagedUser.mockResolvedValue({ user: ananya, move: { kind: 'same_process', kpis_ended: 0, future_kpis_closed: 0, next_cycle_name: null, decide_by: null, manager_id: 'pk' }, open_decision: { decide_by: '2026-12-24', cycle_name: 'Q4 2026' } })
  render(<UserManagement />)
  fireEvent.click(await screen.findByText(/Edit/))
  await waitFor(() => expect(client.getManagerOptions).toHaveBeenCalled())
  fireEvent.change(screen.getByLabelText('Reports to'), { target: { value: 'pk' } })
  fireEvent.click(screen.getByText(/Save Changes/))
  await waitFor(() => expect(client.updateManagedUser).toHaveBeenCalledWith('a1', { manager_id: 'pk' }))
  const msg = await screen.findByText(/Prerna Kaur has been told and decides by/)
  expect(msg.textContent).not.toMatch(/carry over/)
})

describe('one action: department, manager and PKT process (14 Dec 2026)', () => {
  const ananya = { ...me, id: 'a1', full_name: 'Ananya Deshpande', role: 'individual_contributor', department_id: 'cs', department_name: 'Customer Service',
    manager_id: 'jb', manager_name: 'Jaspal Bhati', pkt_process_id: 'p-in' }
  const opts = {
    can_move: true,
    managers: [{ id: 'jb', full_name: 'Jaspal Bhati', role: 'manager', department_id: 'cs', department_name: 'Customer Service' },
               { id: 'pk', full_name: 'Prerna Kaur', role: 'manager', department_id: 'sales', department_name: 'Sales' }],
    heads: [{ department_id: 'sales', head_user_id: 'pk' }],
    processes: [{ id: 'p-in', name: 'Inbound support' }, { id: 'p-out', name: 'Outbound sales' }],
    team_process: [{ manager_id: 'pk', pkt_process_id: 'p-out' }], dept_process: [],
  }
  beforeEach(() => {
    const c = client as any
    c.getManagedUsers.mockResolvedValue({ users: [ananya], total: 1 })
    c.getDepartments.mockResolvedValue({ departments: [{ id: 'cs', name: 'Customer Service' }, { id: 'sales', name: 'Sales' }] })
    c.getManagerOptions.mockResolvedValue(opts)
  })

  test('the new team\'s process is suggested and saved with the department and manager', async () => {
    render(<UserManagement />)
    fireEvent.click(await screen.findByText(/Edit/))
    await waitFor(() => expect(client.getManagerOptions).toHaveBeenCalled())
    expect((await screen.findByLabelText('PKT process') as HTMLSelectElement).value).toBe('p-in')
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'sales' } })
    expect((screen.getByLabelText('Reports to') as HTMLSelectElement).value).toBe('pk')
    expect((screen.getByLabelText('PKT process') as HTMLSelectElement).value).toBe('p-out')
    expect(screen.getByText(/Outbound sales suggested \(their new team answers it\)/)).toBeTruthy()
    expect(screen.getByTestId('move-warning').textContent).toMatch(/move to other work in Prerna Kaur's team/)
    fireEvent.click(screen.getByText(/Save Changes/))
    await waitFor(() => expect(client.updateManagedUser).toHaveBeenCalledWith('a1', { department_id: 'sales', manager_id: 'pk', pkt_process_id: 'p-out' }))
  })

  test('not HR: department, manager and process cannot be changed', async () => {
    (client as any).getManagerOptions.mockResolvedValue({ can_move: false, managers: [], heads: [], processes: [], team_process: [], dept_process: [] })
    render(<UserManagement />)
    fireEvent.click(await screen.findByText(/Edit/))
    expect(await screen.findByText(/Only HR moves people/)).toBeTruthy()
    expect(screen.getByLabelText('Department')).toBeDisabled()
    expect(screen.getByLabelText('Reports to')).toBeDisabled()
  })
})
