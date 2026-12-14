import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import MovesElsewhere from './MovesElsewhere'
import { getKpiMoves } from '../api/client'

jest.mock('../api/client', () => ({ getKpiMoves: jest.fn() }))

const item = { move_id: 'm1', user_id: 'a1', full_name: 'Ananya Deshpande', moved_on: '2026-12-14', decide_by: '2026-12-24', review_cycle_id: 'q4', cycle_name: 'Q4 2026' }

test('a move decided in another cycle is shown with a link to that cycle', async () => {
  (getKpiMoves as jest.Mock).mockResolvedValue({ items: [item] })
  const onOpen = jest.fn()
  render(<MovesElsewhere cycleId="q1" onOpen={onOpen} />)
  expect(await screen.findByText(/moved to your team on/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Open Q4 2026' }))
  expect(onOpen).toHaveBeenCalledWith('q4')
})

test('nothing when the move is in the cycle on screen (the team row shows it)', async () => {
  (getKpiMoves as jest.Mock).mockResolvedValue({ items: [item] })
  const { container } = render(<MovesElsewhere cycleId="q4" onOpen={jest.fn()} />)
  await waitFor(() => expect(getKpiMoves).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})
