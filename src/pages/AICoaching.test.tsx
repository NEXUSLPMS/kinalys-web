import { render, screen, fireEvent } from '@testing-library/react'
import { AICoachingOff } from './AICoaching'

test('AI Coaching off: employees are told to ask their HR admin, with no button', () => {
  render(<AICoachingOff canEnable={false} />)
  expect(screen.getByText(/Ask your HR admin to switch it on/)).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
})

test('AI Coaching off: HR admins get a button to Organisation settings', () => {
  const open = jest.fn()
  render(<AICoachingOff canEnable onOpenSettings={open} />)
  fireEvent.click(screen.getByRole('button', { name: 'Open Organisation settings' }))
  expect(open).toHaveBeenCalled()
})

jest.mock('../api/client', () => ({
  getMyProfile: jest.fn(),
  getMyScorecard: jest.fn(() => new Promise(() => {})),
  apiClient: { post: jest.fn() },
}))

test('reads the current setting when the page opens: switched on after sign-in shows the coach, not the off page', async () => {
  const { getMyProfile } = require('../api/client')
  getMyProfile.mockResolvedValue({ tenant: { aiCoachingEnabled: true } })
  const AICoaching = require('./AICoaching').default
  render(<AICoaching enabled={false} canEnable />)
  expect(await screen.findByText(/AI Coaching$/)).toBeInTheDocument()
  expect(screen.queryByText('AI Coaching is switched off')).toBeNull()
})

test('switched off after sign-in shows the off page', async () => {
  const { getMyProfile } = require('../api/client')
  getMyProfile.mockResolvedValue({ tenant: { aiCoachingEnabled: false } })
  const AICoaching = require('./AICoaching').default
  render(<AICoaching enabled canEnable={false} />)
  expect(await screen.findByText('AI Coaching is switched off')).toBeInTheDocument()
})
