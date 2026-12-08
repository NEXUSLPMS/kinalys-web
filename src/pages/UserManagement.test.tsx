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
