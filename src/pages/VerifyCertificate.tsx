import { useEffect, useState } from 'react'
import { verifyCertificate, CertificateCheck } from '../api/client'
import { longDay } from '../utils/certificateText'

// W4: the public verify page — app.kinalys.io/verify/<code>, no login (the API route is
// public by Sanmeet's approval, 24 Dec 2026). Shows only the holder's name, the course,
// the organisation, the dates and whether it is valid.

export function codeFromPath(pathname: string): string | null {
  const m = /^\/verify\/([0-9a-fA-F-]{32,40})\/?$/.exec(pathname)
  return m ? m[1] : null
}

export default function VerifyCertificate({ code }: { code: string }) {
  const [state, setState] = useState<'loading' | 'found' | 'missing' | 'error'>('loading')
  const [cert, setCert] = useState<CertificateCheck | null>(null)

  useEffect(() => {
    let live = true
    verifyCertificate(code)
      .then((c) => { if (!live) return; setCert(c); setState(c ? 'found' : 'missing') })
      .catch(() => { if (live) setState('error') })
    return () => { live = false }
  }, [code])

  const box: React.CSSProperties = { maxWidth: '520px', margin: '64px auto', padding: '32px', borderRadius: '12px', border: '1px solid #e5e7eb', background: '#ffffff', fontFamily: 'DM Sans, Arial, sans-serif', color: '#1f2937' }
  const row = (label: string, value: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', padding: '10px 0', borderTop: '1px solid #f3f4f6', fontSize: '14px' }}>
      <span style={{ color: '#6b7280' }}>{label}</span><span style={{ fontWeight: 600, textAlign: 'right' }}>{value}</span>
    </div>
  )

  return (
    <main style={{ minHeight: '100vh', background: '#f8fafc', padding: '1px 16px' }}>
      <div style={box}>
        <div style={{ fontSize: '12px', letterSpacing: '2px', color: '#0f766e', fontWeight: 700, marginBottom: '8px' }}>CERTIFICATE CHECK</div>
        {state === 'loading' && <p>Checking&hellip;</p>}
        {state === 'missing' && (
          <>
            <h1 style={{ fontSize: '20px', margin: '0 0 8px' }}>No certificate found</h1>
            <p style={{ color: '#6b7280', fontSize: '14px' }}>No certificate matches this link. Check that the whole link or QR code was used.</p>
          </>
        )}
        {state === 'error' && (
          <>
            <h1 style={{ fontSize: '20px', margin: '0 0 8px' }}>Could not check right now</h1>
            <p style={{ color: '#6b7280', fontSize: '14px' }}>Please try again in a few minutes.</p>
          </>
        )}
        {state === 'found' && cert && (
          <>
            <h1 style={{ fontSize: '22px', margin: '0 0 4px' }}>
              {cert.status === 'valid' ? 'Valid certificate' : 'Expired certificate'}
            </h1>
            <p style={{ color: cert.status === 'valid' ? '#047857' : '#b45309', fontSize: '14px', margin: '0 0 16px' }}>
              {cert.status === 'valid' ? 'This certificate was issued through Kinalys and is valid.' : 'This certificate was issued through Kinalys and has expired.'}
            </p>
            {row('Awarded to', cert.holder_name)}
            {row('Course', cert.course_title)}
            {row('Issued by', cert.organisation)}
            {row('Date of issue', longDay(cert.issued_on))}
            {row('Valid until', cert.valid_until ? longDay(cert.valid_until) : 'Does not expire')}
          </>
        )}
        <div style={{ marginTop: '24px', fontSize: '11px', color: '#9ca3af' }}>Kinalys &middot; kinalys.io</div>
      </div>
    </main>
  )
}
