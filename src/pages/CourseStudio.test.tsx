import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import CourseStudio from './CourseStudio'
import CourseCatalog from './CourseCatalog'
import { getStudioCourses, createStudioCourse, getLmsCourses } from '../api/client'

jest.mock('../api/client', () => ({
  getStudioCourses: jest.fn(),
  getStudioCategories: jest.fn(() => Promise.resolve({ categories: [] })),
  createStudioCourse: jest.fn(),
  updateStudioCourse: jest.fn(),
  publishStudioCourse: jest.fn(),
  uploadScormPackage: jest.fn(),
  getLmsCourses: jest.fn(),
  enrollCourse: jest.fn(),
}))

const draft = { id: 'c1', title: 'Fire Safety', description: null, category: null, difficulty: 'beginner', duration_hours: 1, is_mandatory: false, status: 'draft', section_count: 0 }

beforeEach(() => {
  (getStudioCourses as jest.Mock).mockResolvedValue({ courses: [draft] });
  (createStudioCourse as jest.Mock).mockResolvedValue({ course: { ...draft, id: 'c2', title: 'New' } })
})

test('a draft without content cannot be published; packages go on drafts', async () => {
  render(<CourseStudio />)
  await screen.findByText('Fire Safety')
  expect(screen.getByText('Draft')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '5. Publish' })).toBeDisabled()
  expect(screen.getByText('2. Add SCORM package (.zip)')).toBeInTheDocument()
})

test('the author must choose Mandatory or Optional before a draft is created', async () => {
  render(<CourseStudio />)
  await screen.findByText('Fire Safety')
  fireEvent.click(screen.getByRole('button', { name: 'New course' }))
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create draft' }))
  expect(await screen.findByText('Choose whether the course is mandatory or optional.')).toBeInTheDocument()
  expect(createStudioCourse).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText('Mandatory'))
  fireEvent.click(screen.getByRole('button', { name: 'Create draft' }))
  await waitFor(() => expect(createStudioCourse).toHaveBeenCalledWith(expect.objectContaining({ title: 'New', is_mandatory: true })))
})

test('catalogue shows the Mandatory badge only on mandatory courses, and no upload control', async () => {
  (getLmsCourses as jest.Mock).mockResolvedValue({ courses: [
    { id: 'a', title: 'Must do', difficulty: 'beginner', category: 'HR', is_mandatory: true, duration_hours: 1 },
    { id: 'b', title: 'Nice to have', difficulty: 'beginner', category: 'HR', is_mandatory: false, duration_hours: 1 },
  ] })
  render(<CourseCatalog />)
  await screen.findByText('Must do')
  expect(screen.getAllByText('Mandatory')).toHaveLength(1)
  expect(screen.queryByText(/SCORM package/)).toBeNull()
})

test('category: the organisation\'s saved categories are offered; a new one can be typed', async () => {
  const api = require('../api/client')
  api.getStudioCourses.mockResolvedValue({ courses: [] })
  api.getStudioCategories.mockResolvedValue({ categories: ['Cloud Telephony'] })
  render(<CourseStudio />)
  fireEvent.click(await screen.findByRole('button', { name: 'New course' }))
  const select = await screen.findByLabelText('Category')
  await screen.findByRole('option', { name: 'Cloud Telephony' })
  fireEvent.change(select, { target: { value: '__new' } })
  expect(screen.getByPlaceholderText('New category name')).toBeInTheDocument()
})
