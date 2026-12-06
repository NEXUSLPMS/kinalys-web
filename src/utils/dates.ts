// Kinalys -- dates in the CLIENT's timezone (PRD v29 section 14).
//
// Every date the customer app shows or computes goes through here. Two kinds:
//  - an INSTANT (timestamptz: created_at, completed_at, issued_at ...) is shown
//    in the tenant's zone: fmtDate / fmtDateTime.
//  - a CALENDAR DAY (DATE columns: pip_start_date, scheduled_date, start_date,
//    module_change_date, check_in_date ...) is shown exactly as stored, never
//    shifted by any zone: fmtDay.
// "Today" / month / quarter for logic (overdue, defaults, date-picker min) are
// the tenant's: todayISO, tenantParts.
//
// The zone comes from /users/me (tenant.timeZone) via setTenantTimeZone. Until
// that loads, the browser's own zone is used (the old behaviour). Locale is en-IN.

const LOCALE = 'en-IN'

function browserZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { return 'UTC' }
}

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz.trim()) return false
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() }); return true } catch { return false }
}

let zone = browserZone()

/** Set from /users/me. An invalid or empty value leaves the current zone unchanged. */
export function setTenantTimeZone(tz: string | null | undefined): void {
  if (isValidTimeZone(tz)) zone = tz.trim()
}

export function tenantTimeZone(): string { return zone }

type DateInput = string | number | Date | null | undefined

function toDate(v: DateInput): Date | null {
  if (v === null || v === undefined || v === '') return null
  const d = v instanceof Date ? v : new Date(v)
  return isNaN(d.getTime()) ? null : d
}

const DATE_OPTS: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
const TIME_OPTS: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }

/** An instant as a date in the tenant's zone, e.g. "4 Dec 2026". '' if missing/invalid. */
export function fmtDate(v: DateInput, opts: Intl.DateTimeFormatOptions = DATE_OPTS): string {
  const d = toDate(v)
  return d ? new Intl.DateTimeFormat(LOCALE, { ...opts, timeZone: zone }).format(d) : ''
}

/** An instant as date + time in the tenant's zone, e.g. "4 Dec 2026, 09:05 am". */
export function fmtDateTime(v: DateInput, opts: Intl.DateTimeFormatOptions = { ...DATE_OPTS, ...TIME_OPTS }): string {
  return fmtDate(v, opts)
}

/**
 * A DATE column (calendar day) exactly as stored. Accepts 'YYYY-MM-DD' or the
 * ISO string the API serialises it as ('YYYY-MM-DDT00:00:00.000Z'); only the
 * day part is used, and it is formatted in UTC so no zone can move it.
 */
export function fmtDay(v: string | null | undefined, opts: Intl.DateTimeFormatOptions = DATE_OPTS): string {
  const day = dayPart(v)
  if (!day) return ''
  return new Intl.DateTimeFormat(LOCALE, { ...opts, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
}

/** 'YYYY-MM-DD' from a DATE value, or null. */
export function dayPart(v: string | null | undefined): string | null {
  if (typeof v !== 'string') return null
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(v)
  return m ? m[1] : null
}

/** Short name of the tenant's zone, e.g. "IST" (or "GMT+4" where no abbreviation exists). */
export function zoneLabel(now: Date = new Date()): string {
  try {
    const p = new Intl.DateTimeFormat(LOCALE, { timeZone: zone, timeZoneName: 'short' }).formatToParts(now)
    return p.find(x => x.type === 'timeZoneName')?.value || zone
  } catch { return zone }
}

/** The tenant's calendar parts now: year, month (1-12), day, weekday (0 = Sunday), quarter (1-4). */
export function tenantParts(now: Date = new Date()): { year: number; month: number; day: number; weekday: number; quarter: number } {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
  const p: Record<string, string> = {}
  for (const { type, value } of f.formatToParts(now)) p[type] = value
  const month = +p.month
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday)
  return { year: +p.year, month, day: +p.day, weekday, quarter: Math.ceil(month / 3) }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The tenant's today as 'YYYY-MM-DD' (date-input values, min dates, file names). */
export function todayISO(now: Date = new Date()): string {
  const p = tenantParts(now)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** 'YYYY-MM-DD' plus n calendar days. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 'YYYY-MM-DD' plus n business days (Mon-Fri). */
export function addBusinessDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  let added = 0
  while (added < n) {
    d.setUTCDate(d.getUTCDate() + 1)
    const w = d.getUTCDay()
    if (w !== 0 && w !== 6) added++
  }
  return d.toISOString().slice(0, 10)
}

/** Whole calendar days from a to b (b - a). Accepts DATE values in either form. */
export function daysBetween(a: string, b: string): number {
  const x = dayPart(a), y = dayPart(b)
  if (!x || !y) return NaN
  return Math.round((Date.parse(`${y}T00:00:00Z`) - Date.parse(`${x}T00:00:00Z`)) / 86_400_000)
}

/** Calendar days from the tenant's today until a DATE (negative = past). */
export function daysUntil(day: string, now: Date = new Date()): number {
  return daysBetween(todayISO(now), day)
}

/** Minutes the tenant zone is ahead of UTC at a given instant. */
function offsetMinutes(at: number): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  })
  const p: Record<string, string> = {}
  for (const { type, value } of f.formatToParts(new Date(at))) p[type] = value
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
  return Math.round((asUtc - at) / 60_000)
}

/**
 * The instant (ISO, UTC) at which a calendar day 'YYYY-MM-DD' begins in the
 * tenant's zone -- for turning a picked date into a [start, next-start) filter.
 * DST-safe: the offset is re-read at the candidate instant.
 */
export function dayStartISO(day: string): string {
  const guess = Date.parse(`${day}T00:00:00Z`)
  let t = guess - offsetMinutes(guess) * 60_000
  const corrected = guess - offsetMinutes(t) * 60_000
  if (corrected !== t) t = corrected
  return new Date(t).toISOString()
}

// Browsers list some IANA zones under legacy ids (ICU/CLDR canonical names).
// Offer the modern ones, which is what the platform stores (e.g. Asia/Kolkata).
const MODERN_ZONE: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon', 'Europe/Kiev': 'Europe/Kyiv', 'Atlantic/Faeroe': 'Atlantic/Faroe',
  'America/Godthab': 'America/Nuuk', 'Pacific/Truk': 'Pacific/Chuuk', 'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Enderbury': 'Pacific/Kanton',
}

/** A zone id in its modern form (e.g. Asia/Calcutta -> Asia/Kolkata). */
export function modernZone(tz: string): string {
  return MODERN_ZONE[tz] ?? tz
}

/** The device's (browser's) own IANA zone, modernised; null if unavailable or invalid. */
export function deviceTimeZone(): string | null {
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone
    return isValidTimeZone(z) ? modernZone(z) : null
  } catch { return null }
}

/** IANA zones for a picker: modern ids, always UTC, always the current value. */
export function timeZoneOptions(current?: string | null): string[] {
  let zones: string[] = []
  try { zones = (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone') } catch { /* old browser */ }
  const set = new Set(zones.map(z => MODERN_ZONE[z] ?? z))
  set.add('UTC')
  if (current) set.add(current)
  return Array.from(set).sort()
}
