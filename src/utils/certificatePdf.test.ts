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
