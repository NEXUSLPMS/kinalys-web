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
