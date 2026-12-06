import { useState } from 'react'
import { declineTimezonePrompt, setMyTimezone } from '../api/client'
import { deviceTimeZone, modernZone, setTenantTimeZone } from '../utils/dates'

// Device-zone prompt (W54, PRD v29 section 14.4). Shown when this device's
// timezone differs from the zone the user's dates are shown in, unless the user
// already declined this exact device zone. Accept sets their personal zone;
// decline is remembered (and audited) so it is asked again only when the device
// zone changes. Never shown during view-as (the app does not render it then).
// Org deadlines always stay on the organisation's zone.
export function shouldPrompt(device: string | null, effective: string, declined: string | null): device is string {
  if (!device) return false
  if (modernZone(effective) === device) return false
  if (declined && modernZone(declined) === device) return false
  return true
}

export default function TimezonePrompt({ effective, declined, orgZone, onChanged }: {
  effective: string
  declined: string | null
  orgZone: string
  onChanged: (personal: string | null) => void
}) {
  const [device] = useState(() => deviceTimeZone())
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (hidden || !shouldPrompt(device, effective, declined)) return null

  async function accept() {
    setBusy(true); setError(null)
    try {
      await setMyTimezone(device, 'prompt')
      setTenantTimeZone(device)
      onChanged(device)
      setHidden(true)
    } catch {
      setError('Could not save your timezone. Please try again.')
    } finally { setBusy(false) }
  }

  async function decline() {
    setBusy(true); setError(null)
    try {
      await declineTimezonePrompt(device!)
      setHidden(true)
    } catch {
      setError('Could not save your choice. Please try again.')
    } finally { setBusy(false) }
  }

  return (
    <div role="region" aria-label="Timezone" style={{ background: 'var(--k-bg-surface)', borderBottom: '1px solid var(--k-border-default)', padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '13px', color: 'var(--k-text-primary)' }}>
      <span>
        Your device is set to <strong>{device}</strong>, but Kinalys is showing times in <strong>{effective}</strong>.
        {' '}Show your times in {device}? Deadlines still follow your organisation ({orgZone}).
      </span>
      <button type="button" className="k-btn k-btn-primary" style={{ fontSize: '12px', padding: '4px 12px' }} disabled={busy} onClick={accept}>
        Use {device}
      </button>
      <button type="button" className="k-btn k-btn-secondary" style={{ fontSize: '12px', padding: '4px 12px' }} disabled={busy} onClick={decline}>
        Keep {effective}
      </button>
      {error && <span role="alert" style={{ color: 'var(--k-danger-text)' }}>{error}</span>}
    </div>
  )
}
