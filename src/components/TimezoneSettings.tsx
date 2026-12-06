import { useEffect, useState } from 'react'
import { getMyProfile, setTenantTimezone } from '../api/client'
import { setTenantTimeZone, timeZoneOptions, zoneLabel } from '../utils/dates'

// Organisation timezone (PRD v29 section 14). Every date in Kinalys -- today,
// deadlines, quarters, reminders -- follows it. Only a super admin can change
// it (the API enforces this too); other roles see it read-only.
export default function TimezoneSettings() {
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<string | null>(null)
  const [current, setCurrent] = useState('UTC')
  const [choice, setChoice] = useState('UTC')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getMyProfile()
      .then(data => {
        const tz = data?.user?.tenant?.timeZone || 'UTC'
        setRole(data?.user?.role ?? null)
        setCurrent(tz)
        setChoice(tz)
      })
      .catch(() => setError('Could not load the organisation timezone.'))
      .finally(() => setLoading(false))
  }, [])

  async function save() {
    if (saving || choice === current) return
    setSaving(true); setError(null); setMessage(null)
    try {
      const r = await setTenantTimezone(choice)
      setTenantTimeZone(r.timezone)
      setCurrent(r.timezone)
      setMessage(`Saved. Dates now follow ${r.timezone} (${zoneLabel()}). The change is recorded in the audit log.`)
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not save the timezone. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Loading&hellip;</div>

  const canEdit = role === 'super_admin'
  return (
    <div style={{ maxWidth: '560px' }}>
      <div style={{ marginBottom: '16px', fontSize: '14px', color: 'var(--k-text-secondary)', lineHeight: 1.7 }}>
        Kinalys uses your organisation&rsquo;s timezone for every date: what counts as today, cycle deadlines, quarters and reminders.
      </div>
      <div style={{ fontSize: '13px', color: 'var(--k-text-primary)', marginBottom: '12px' }}>
        Current timezone: <strong>{current}</strong>
      </div>
      {canEdit ? (
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label htmlFor="org-timezone" style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Change to</label>
          <select id="org-timezone" value={choice} onChange={e => setChoice(e.target.value)} disabled={saving}
            style={{ padding: '8px 10px', fontSize: '13px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', minWidth: '240px' }}>
            {timeZoneOptions(current).map(z => <option key={z} value={z}>{z}</option>)}
          </select>
          <button type="button" className="k-btn k-btn-primary" onClick={save} disabled={saving || choice === current}>
            {saving ? 'Saving\u2026' : 'Save'}
          </button>
        </div>
      ) : (
        <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Only a super admin can change the organisation timezone.</div>
      )}
      {message && <div role="status" style={{ marginTop: '14px', fontSize: '13px', color: 'var(--k-success-text)' }}>{message}</div>}
      {error && <div role="alert" style={{ marginTop: '14px', fontSize: '13px', color: 'var(--k-danger-text)' }}>{error}</div>}
    </div>
  )
}
