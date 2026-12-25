import { useEffect, useState } from 'react'
import { getTenantLogo, uploadTenantLogo, deleteTenantLogo } from '../api/client'

// W4: the organisation's logo, printed on certificates. Super admin / HR admin
// (the API checks). PNG or JPG, 1 MB at most; without one, the certificate shows the
// organisation's name.

export const MAX_LOGO_BYTES = 1024 * 1024

export default function LogoSettings() {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function load() {
    try {
      const blob = await getTenantLogo()
      setUrl((old) => { if (old) URL.revokeObjectURL(old); return blob ? URL.createObjectURL(blob) : null })
    } catch { setError('Could not load the logo.') } finally { setLoading(false) }
  }
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function pick(f: File | undefined) {
    if (!f) return
    setError(null); setNotice(null)
    if (!/\.(png|jpe?g)$/i.test(f.name)) { setError('Upload a PNG or JPG image.'); return }
    if (f.size > MAX_LOGO_BYTES) { setError('The logo must be 1 MB or smaller.'); return }
    setBusy(true)
    try { await uploadTenantLogo(f); setNotice('Logo saved. It appears on certificates from now on.'); await load() }
    catch (e: any) { setError(e?.response?.data?.message || 'Could not save the logo.') }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!window.confirm('Remove the logo? Certificates will show the organisation name instead.')) return
    setBusy(true); setError(null); setNotice(null)
    try { await deleteTenantLogo(); setNotice('Logo removed.'); await load() }
    catch (e: any) { setError(e?.response?.data?.message || 'Could not remove the logo.') }
    finally { setBusy(false) }
  }

  return (
    <div className="k-card" style={{ padding: '20px', maxWidth: '640px' }}>
      <div className="k-card-title" style={{ marginBottom: '4px' }}>Organisation logo</div>
      <div style={{ fontSize: '12px', color: 'var(--k-text-muted)', marginBottom: '16px' }}>
        Printed on every course certificate. PNG or JPG, 1 MB at most; a wide logo on a white or transparent background works best.
        Without a logo, certificates show your organisation&rsquo;s name.
      </div>
      {error && <div role="alert" style={{ fontSize: '13px', color: 'var(--k-danger-text)', marginBottom: '10px' }}>{error}</div>}
      {notice && <div style={{ fontSize: '13px', color: 'var(--k-success-text)', marginBottom: '10px' }}>{notice}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
        <div style={{ width: '200px', height: '80px', border: '1px dashed var(--k-border-default)', borderRadius: 'var(--k-radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ffffff' }}>
          {loading ? <span style={{ fontSize: '12px', color: '#6b7280' }}>Loading&hellip;</span>
            : url ? <img src={url} alt="Organisation logo" style={{ maxWidth: '190px', maxHeight: '70px' }} />
            : <span style={{ fontSize: '12px', color: '#6b7280' }}>No logo yet</span>}
        </div>
        <label className="k-btn k-btn-primary" style={{ fontSize: '13px', cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}>
          {busy ? 'Saving\u2026' : url ? 'Replace logo' : 'Upload logo'}
          <input type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" disabled={busy} style={{ display: 'none' }}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; pick(f) }} />
        </label>
        {url && <button type="button" className="k-btn" style={{ fontSize: '13px' }} disabled={busy} onClick={remove}>Remove</button>}
      </div>
    </div>
  )
}
