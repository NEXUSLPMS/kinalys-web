import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import CourseStudio from './CourseStudio'
import CourseCatalog from './CourseCatalog'
import { getStudioCourses, createStudioCourse, getLmsCourses } from '../api/client'

jest.mock('../api/client', () => ({
  getStudioCourses: jest.fn(),
  getStudioCategories: jest.fn(() => Promise.resolve({ categories: [] })),
  createStudioCourse: jest.fn(),
  updateStudioCourse: jest.fn(),
  submitStudioCourse: jest.fn(),
  withdrawStudioCourse: jest.fn(),
  newStudioVersion: jest.fn(),
  uploadScormPackage: jest.fn(),
  getLmsCourses: jest.fn(),
  enrollCourse: jest.fn(),
}))

const draft = { id: 'c1', title: 'Fire Safety', description: null, category: null, difficulty: 'beginner', duration_hours: 1, is_mandatory: false, status: 'draft', section_count: 0 }

beforeEach(() => {
  (getStudioCourses as jest.Mock).mockResolvedValue({ courses: [draft] });
  (createStudioCourse as jest.Mock).mockResolvedValue({ course: { ...draft, id: 'c2', title: 'New' } })
})

test('a draft without content cannot be sent for approval; content and packages go on drafts', async () => {
  render(<CourseStudio />)
  await screen.findByText('Fire Safety')
  expect(screen.getByText('Draft')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send for approval' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Content' })).toBeInTheDocument()
  expect(screen.getByText('Add SCORM package (.zip)')).toBeInTheDocument()
})

test('W2 states: waiting (no edits, withdraw), sent back (the note shown), live (new version), replaced (hidden)', async () => {
  const api = require('../api/client')
  api.getStudioCourses.mockResolvedValue({ courses: [
    { ...draft, id: 'r', title: 'In review course', status: 'in_review', section_count: 2, review_approver_name: 'Asha Rao', review_stage: 'ld_head' },
    { ...draft, id: 'b', title: 'Returned course', status: 'draft', section_count: 2, returned_reason: 'Update the 2027 rate card slide.', returned_by_name: 'Asha Rao' },
    { ...draft, id: 'l', title: 'Live course', status: 'published', section_count: 2, version_no: 2 },
    { ...draft, id: 'o', title: 'Old version', status: 'retired', section_count: 2 },
  ] })
  api.withdrawStudioCourse.mockResolvedValue({ ok: true })
  api.newStudioVersion.mockResolvedValue({ course: { ...draft, id: 'l2', version_no: 3 } })
  render(<CourseStudio />)
  await screen.findByText('In review course')
  expect(screen.getByText(/Waiting for Asha Rao \(L&D\)/)).toBeInTheDocument()
  expect(screen.getByText(/Update the 2027 rate card slide\./)).toBeInTheDocument()
  expect(screen.getByText('Version 2')).toBeInTheDocument()
  expect(screen.queryByText('Old version')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Withdraw to change it' }))
  await waitFor(() => expect(api.withdrawStudioCourse).toHaveBeenCalledWith('r'))
  await screen.findByText(/is a draft again/)
  fireEvent.click(screen.getByRole('button', { name: 'New version' }))
  await waitFor(() => expect(api.newStudioVersion).toHaveBeenCalledWith('l'))
})

test('sending for approval confirms Mandatory, then says who decides', async () => {
  const api = require('../api/client')
  api.getStudioCourses.mockResolvedValue({ courses: [{ ...draft, section_count: 1 }] })
  api.submitStudioCourse.mockResolvedValue({ course: { ...draft, status: 'in_review' }, published: false })
  render(<CourseStudio />)
  fireEvent.click(await screen.findByRole('button', { name: 'Send for approval' }))
  expect(screen.getByText('Send for approval as optional?')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Yes, send' }))
  expect(await screen.findByText(/was sent for approval/)).toBeInTheDocument()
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
