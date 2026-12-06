import { useEffect, useState } from 'react'
import { getMyProfile, setMyTimezone } from '../api/client'
import { deviceTimeZone, setTenantTimeZone, timeZoneOptions, zoneLabel } from '../utils/dates'

// My timezone (W54, PRD v29 section 14.4). Changes only how dates are shown to
// this user; organisation deadlines keep following the organisation's zone.
const FOLLOW = '__follow_org__'

export default function MyTimezoneSettings() {
  const [loading, setLoading] = useState(true)
  const [orgZone, setOrgZone] = useState('UTC')
  const [saved, setSaved] = useState<string | null>(null)
  const [choice, setChoice] = useState(FOLLOW)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const device = deviceTimeZone()

  useEffect(() => {
    getMyProfile()
      .then(d => {
        const org = d?.user?.tenant?.timeZone || 'UTC'
        const mine = d?.user?.timeZone ?? null
        setOrgZone(org); setSaved(mine); setChoice(mine ?? FOLLOW)
      })
      .catch(() => setError('Could not load your timezone.'))
      .finally(() => setLoading(false))
  }, [])

  const target = choice === FOLLOW ? null : choice
  async function save() {
    if (saving || target === saved) return
    setSaving(true); setError(null); setMessage(null)
    try {
      const r = await setMyTimezone(target, 'settings')
      setSaved(r.timeZone)
      setTenantTimeZone(r.timeZone ?? orgZone)
      setMessage(r.timeZone ? `Saved. Your dates now show in ${r.timeZone} (${zoneLabel()}).` : `Saved. Your dates follow your organisation (${orgZone}).`)
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not save. Please try again.')
    } finally { setSaving(false) }
  }

  return (
    <div className="k-card">
      <div className="k-card-header">
        <div className="k-card-title">{'\u{1F552}'} My Timezone</div>
      </div>
      {loading ? (
        <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Loading&hellip;</div>
      ) : (
        <div style={{ fontSize: '13px', color: 'var(--k-text-primary)' }}>
          <div style={{ color: 'var(--k-text-secondary)', lineHeight: 1.6, marginBottom: '12px' }}>
            Choose how times are shown to you. Deadlines and cycle dates always follow your organisation ({orgZone}).
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select aria-label="My timezone" value={choice} onChange={e => setChoice(e.target.value)} disabled={saving}
              style={{ padding: '8px 10px', fontSize: '13px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', minWidth: '240px' }}>
              <option value={FOLLOW}>Follow my organisation ({orgZone})</option>
              {timeZoneOptions(saved).map(z => <option key={z} value={z}>{z}</option>)}
            </select>
            <button type="button" className="k-btn k-btn-primary" style={{ fontSize: '12px', padding: '6px 14px' }} onClick={save} disabled={saving || target === saved}>
              {saving ? 'Saving\u2026' : 'Save'}
            </button>
          </div>
          {device && device !== (saved ?? orgZone) && (
            <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--k-text-muted)' }}>
              This device is set to {device}.
            </div>
          )}
          {message && <div role="status" style={{ marginTop: '12px', color: 'var(--k-success-text)' }}>{message}</div>}
          {error && <div role="alert" style={{ marginTop: '12px', color: 'var(--k-danger-text)' }}>{error}</div>}
        </div>
      )}
    </div>
  )
}
