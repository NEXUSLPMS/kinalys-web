import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import CourseApprovals from './CourseApprovals'

jest.mock('../api/client', () => ({
  getCourseReviews: jest.fn(),
  getCourseReview: jest.fn(),
  approveCourseReview: jest.fn(),
  returnCourseReview: jest.fn(),
  getBlockFile: jest.fn(),
  launchScormSection: jest.fn(),
  saveScormRuntime: jest.fn(),
  previewScormSection: jest.fn(),
}))
const api = require('../api/client')

const item = { id: 'rv1', course_id: 'c1', stage: 'manager', step: 1, title: 'Objection handling', version_no: 1, thumbnail_emoji: '\u{1F4D8}', author_name: 'Ravi', section_count: 1, waiting_days: 3, created_at: '2027-01-01' }
const detail = {
  review: { id: 'rv1', course_id: 'c1', stage: 'manager', step: 1, author_name: 'Ravi', created_at: '2027-01-01' },
  course: { id: 'c1', title: 'Objection handling', description: null, category: null, difficulty: 'beginner', duration_hours: 1, is_mandatory: true, status: 'in_review', version_no: 1 },
  sections: [{ id: 's1', title: 'Intro', content: '# Welcome', section_order: 1, section_type: 'text' }],
  history: [],
}

test('nothing waiting: the panel is not shown', async () => {
  api.getCourseReviews.mockResolvedValue({ reviews: [] })
  const { container } = render(<CourseApprovals />)
  await waitFor(() => expect(api.getCourseReviews).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
})

test('review → the blocks render → approve', async () => {
  api.getCourseReviews.mockResolvedValueOnce({ reviews: [item] }).mockResolvedValue({ reviews: [] })
  api.getCourseReview.mockResolvedValue(detail)
  api.approveCourseReview.mockResolvedValue({ published: false, next_approver_id: 'h' })
  render(<CourseApprovals />)
  expect(await screen.findByText(/waiting 3 days/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Review' }))
  expect(await screen.findByRole('heading', { name: 'Welcome' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
  expect(await screen.findByText(/goes to L&D for the final approval/)).toBeInTheDocument()
})

test('send back needs a 20-character note', async () => {
  api.getCourseReviews.mockResolvedValue({ reviews: [item] })
  api.getCourseReview.mockResolvedValue(detail)
  api.returnCourseReview.mockResolvedValue({ ok: true })
  render(<CourseApprovals />)
  fireEvent.click(await screen.findByRole('button', { name: 'Review' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Send back' }))
  const send = () => screen.getAllByRole('button', { name: 'Send back' }).at(-1)!
  fireEvent.change(screen.getByLabelText(/What needs to change/), { target: { value: 'too short' } })
  expect(send()).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/What needs to change/), { target: { value: 'Please update the 2027 rate card slide.' } })
  fireEvent.click(send())
  await waitFor(() => expect(api.returnCourseReview).toHaveBeenCalledWith('rv1', 'Please update the 2027 rate card slide.'))
})
