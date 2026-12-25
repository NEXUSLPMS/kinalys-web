import { TextEncoder, TextDecoder } from 'util'
Object.assign(global, { TextEncoder, TextDecoder }) // jsdom lacks them; jsPDF needs them
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { longDay, certificateFileName, buildCertificatePdf } = require('./certificatePdf')

test('dates and file names', () => {
  expect(longDay('2027-03-02')).toBe('2 March 2027')
  expect(certificateFileName('Fire Safety: Level 1 / "Basics"')).toBe('Certificate - Fire Safety Level 1 Basics.pdf')
})

test('the PDF carries the holder, course, organisation, date, number and verify link', async () => {
  const doc = await buildCertificatePdf({
    certificate_number: 'CERT-1', verify_code: 'a'.repeat(32), verify_url: `https://app.kinalys.io/verify/${'a'.repeat(32)}`,
    holder_name: 'Asha Rao', course_title: 'Fire Safety', duration_hours: 1.5, organisation: 'Veridian Solutions',
    issued_on: '2027-03-02', valid_until: null, logo: null,
  })
  const text = doc.output()
  for (const s of ['CERTIFICATE OF COMPLETION', 'Asha Rao', 'Fire Safety', 'Veridian Solutions', '2 March 2027', 'CERT-1', `verify/${'a'.repeat(32)}`, '1.5 hours']) {
    expect(text).toContain(s)
  }
  expect(text).not.toContain('Valid until')
})

const { needsImage } = require('./certificatePdf')
const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const base = {
  certificate_number: 'CERT-2', verify_code: 'b'.repeat(32), verify_url: `https://app.kinalys.io/verify/${'b'.repeat(32)}`,
  duration_hours: null, organisation: 'Veridian Solutions', issued_on: '2027-03-02', valid_until: null, logo: null,
}

test('which text needs drawing by the browser: anything outside Latin-1', () => {
  expect(needsImage('Asha Rao')).toBe(false)
  expect(needsImage('Zoë Müller')).toBe(false)
  expect(needsImage('राहुल शर्मा')).toBe(true)
  expect(needsImage('அருண் குமார்')).toBe(true)
  expect(needsImage('Łukasz')).toBe(true)
})

test('an Indic name is drawn by the browser and placed as an image, never as broken PDF text', async () => {
  const fillText = jest.fn()
  const spy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    font: '', fillStyle: '', textBaseline: '', measureText: (t: string) => ({ width: t.length * 40 }), fillText,
  }) as any)
  const url = jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(PNG_1PX)
  try {
    const doc = await buildCertificatePdf({ ...base, holder_name: 'राहुल शर्मा', course_title: 'अग्नि सुरक्षा' })
    const out = doc.output()
    expect(fillText).toHaveBeenCalledWith('राहुल शर्मा', expect.any(Number), expect.any(Number), expect.any(Number))
    expect(fillText).toHaveBeenCalledWith('अग्नि सुरक्षा', expect.any(Number), expect.any(Number), expect.any(Number))
    expect(out).toMatch(/\/Subtype \/Image/)
    expect(out).toContain('Veridian Solutions') // Latin text stays real PDF text
    expect(out).toContain('CERTIFICATE OF COMPLETION')
  } finally { spy.mockRestore(); url.mockRestore() }
})

test('no canvas available: the certificate is still produced', async () => {
  const spy = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null)
  try {
    const doc = await buildCertificatePdf({ ...base, holder_name: 'राहुल शर्मा', course_title: 'Fire Safety' })
    expect(doc.output()).toContain('Fire Safety')
  } finally { spy.mockRestore() }
})
