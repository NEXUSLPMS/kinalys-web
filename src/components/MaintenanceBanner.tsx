import React, { useEffect, useState } from 'react'
import { getUpcomingMaintenance, type MaintenanceNotice } from '../api/client'
import { currentNotice, noticeText, readDismissed, writeDismissed } from '../utils/maintenanceNotice'

// W53 - planned maintenance banner (PRD 16.5). Shown to every user of an affected
// organisation from 72 hours before a window until it ends; dismissible, and back again
// in the final 24 hours and while it runs. Windows are scheduled by Kinalys staff.

const POLL_MS = 15 * 60_000
const TICK_MS = 60_000

export default function MaintenanceBanner({ userId }: { userId: string }) {
  const [windows, setWindows] = useState<MaintenanceNotice[]>([])
  const [now, setNow] = useState(() => new Date())
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed(userId))

  useEffect(() => {
    let cancelled = false
    const load = () => getUpcomingMaintenance().then(w => { if (!cancelled) setWindows(w) }).catch(() => { /* keep the last known */ })
    load()
    const poll = window.setInterval(load, POLL_MS)
    const tick = window.setInterval(() => setNow(new Date()), TICK_MS)
    return () => { cancelled = true; window.clearInterval(poll); window.clearInterval(tick) }
  }, [])

  const cur = currentNotice(windows, now)
  if (!cur) return null
  const key = `${cur.w.id}:${cur.phase}`
  if (dismissed.includes(key)) return null

  const dismiss = () => { const next = [...dismissed, key]; setDismissed(next); writeDismissed(userId, next) }

  return (
    <div role="status" style={{ background: cur.phase === 'running' ? '#7f1d1d' : '#1e3a5f', color: '#fff', padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px', fontSize: '13px', fontWeight: 600 }}>
      <span>{noticeText(cur.w, cur.phase)}</span>
      <button type="button" className="k-btn k-btn-secondary" style={{ fontSize: '12px', padding: '4px 12px' }} onClick={dismiss} aria-label="Dismiss maintenance notice">
        Dismiss
      </button>
    </div>
  )
}
