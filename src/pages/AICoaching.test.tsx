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
  getMyProfile.mockResolvedValue({ user: { tenant: { aiCoachingEnabled: true } } }) // real /users/me shape
  const AICoaching = require('./AICoaching').default
  render(<AICoaching enabled={false} canEnable />)
  expect(await screen.findByText(/AI Coaching$/)).toBeInTheDocument()
  expect(screen.queryByText('AI Coaching is switched off')).toBeNull()
})

test('switched off after sign-in shows the off page', async () => {
  const { getMyProfile } = require('../api/client')
  getMyProfile.mockResolvedValue({ user: { tenant: { aiCoachingEnabled: false } } }) // real /users/me shape
  const AICoaching = require('./AICoaching').default
  render(<AICoaching enabled canEnable={false} />)
  expect(await screen.findByText('AI Coaching is switched off')).toBeInTheDocument()
})

test('W88: switched off since sign-in (profile said on) -> the page shows the off screen, not the chat', async () => {
  const { getMyProfile } = require('../api/client')
  getMyProfile.mockResolvedValue({ user: { tenant: { aiCoachingEnabled: false } } })
  const AICoaching = require('./AICoaching').default
  render(<AICoaching enabled canEnable />)
  expect(await screen.findByText('AI Coaching is switched off')).toBeInTheDocument()
  expect(screen.queryByText(/AI Coaching$/)).toBeNull()
})

test('W88: the API refusing mid-chat (ai_coaching_off) switches the page to the off screen', async () => {
  const client = require('../api/client')
  client.getMyProfile.mockResolvedValue({ user: { tenant: { aiCoachingEnabled: true } } })
  client.getMyScorecard.mockResolvedValue({ kpis: [] })
  client.apiClient.post.mockRejectedValue({ response: { status: 403, data: { error: 'ai_coaching_off', message: 'off' } } })
  const AICoaching = require('./AICoaching').default
  render(<AICoaching enabled canEnable={false} />)
  fireEvent.click(await screen.findByRole('button', { name: /start/i }))
  expect(await screen.findByText('AI Coaching is switched off')).toBeInTheDocument()
})
