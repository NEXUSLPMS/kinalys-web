// W53 - what the maintenance banner says (PRD 16.5). Pure, so it is tested without a browser.
import type { MaintenanceNotice } from '../api/client'
import { fmtDate, zoneLabel } from './dates'

export type BannerPhase = 'early' | 'final' | 'running'

const WHAT: Record<MaintenanceNotice['kind'], string> = {
  database: 'database maintenance',
  server: 'server maintenance',
  release: 'a platform update',
}

/** The window to show now (running first, then the soonest), with its phase. */
export function currentNotice(windows: MaintenanceNotice[], now: Date = new Date()): { w: MaintenanceNotice; phase: BannerPhase } | null {
  const live = windows.filter(w => new Date(w.ends_at).getTime() > now.getTime())
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
  const w = live[0]
  if (!w) return null
  const toStart = new Date(w.starts_at).getTime() - now.getTime()
  const phase: BannerPhase = toStart <= 0 ? 'running' : toStart <= 24 * 3600_000 ? 'final' : 'early'
  return { w, phase }
}

const day = (v: string) => fmtDate(v, { weekday: 'short', day: 'numeric', month: 'short' })
const time = (v: string) => fmtDate(v, { hour: '2-digit', minute: '2-digit', hour12: false })

/** The banner text, in the organisation's (or the user's own) timezone. */
export function noticeText(w: MaintenanceNotice, phase: BannerPhase): string {
  const z = zoneLabel(new Date(w.starts_at))
  const sameDay = day(w.starts_at) === day(w.ends_at)
  const until = sameDay ? `${time(w.ends_at)} ${z}` : `${day(w.ends_at)}, ${time(w.ends_at)} ${z}`
  if (phase === 'running') {
    return `Kinalys is under ${WHAT[w.kind]} until ${until}. Some pages may not load until then.`
  }
  const when = `${day(w.starts_at)}, ${time(w.starts_at)}\u2013${until}`
  return `Kinalys will be unavailable on ${when} for ${w.short_notice ? 'unplanned' : 'scheduled'} ${WHAT[w.kind]}.`
}

/** Dismissed per user, per window and per phase: it comes back in the final 24 hours. */
export function dismissKey(userId: string): string {
  return `kinalys.maintenance.dismissed.${userId}`
}
export function readDismissed(userId: string): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(dismissKey(userId)) || '[]')
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []
  } catch { return [] }
}
export function writeDismissed(userId: string, keys: string[]): void {
  try { window.localStorage.setItem(dismissKey(userId), JSON.stringify(keys.slice(-20))) } catch { /* storage unavailable: shows again */ }
}
