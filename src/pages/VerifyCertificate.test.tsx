import { render, screen } from '@testing-library/react'
import VerifyCertificate, { codeFromPath } from './VerifyCertificate'

const CODE = '0123456789abcdef0123456789abcdef'

test('only /verify/<code> opens the public page', () => {
  expect(codeFromPath(`/verify/${CODE}`)).toBe(CODE)
  expect(codeFromPath('/verify/abc')).toBeNull()
  expect(codeFromPath(`/home/verify/${CODE}`)).toBeNull()
})

test('a valid certificate shows name, course, organisation and dates', async () => {
  (global as any).fetch = jest.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({
    status: 'valid', holder_name: 'Asha Rao', course_title: 'Fire Safety', organisation: 'Veridian Solutions', issued_on: '2027-03-02', valid_until: null,
  }) })
  render(<VerifyCertificate code={CODE} />)
  expect(await screen.findByRole('heading', { name: 'Valid certificate' })).toBeInTheDocument()
  expect(screen.getByText('Asha Rao')).toBeInTheDocument()
  expect(screen.getByText('2 March 2027')).toBeInTheDocument()
  expect(screen.getByText('Does not expire')).toBeInTheDocument()
  expect((global as any).fetch).toHaveBeenCalledWith(expect.stringContaining(`/public/certificates/${CODE}`), expect.anything())
})

test('an unknown code says so', async () => {
  (global as any).fetch = jest.fn().mockResolvedValue({ status: 404, ok: false, json: async () => ({}) })
  render(<VerifyCertificate code={CODE} />)
  expect(await screen.findByRole('heading', { name: 'No certificate found' })).toBeInTheDocument()
})
