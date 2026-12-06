import {
  addBusinessDays, addDays, dayPart, dayStartISO, daysBetween, daysUntil, fmtDate, fmtDateTime, fmtDay,
  setTenantTimeZone, tenantParts, tenantTimeZone, timeZoneOptions, todayISO, zoneLabel,
} from './dates'

// 2026-12-31 20:00 UTC = 2027-01-01 01:30 IST: day, month, quarter and year all differ.
const NYE = new Date('2026-12-31T20:00:00Z')

describe('tenant timezone', () => {
  afterEach(() => setTenantTimeZone('Asia/Kolkata'))

  test('invalid zone is ignored, valid zone is set', () => {
    setTenantTimeZone('Asia/Kolkata')
    setTenantTimeZone('Mars/Olympus')
    setTenantTimeZone('')
    setTenantTimeZone(null)
    expect(tenantTimeZone()).toBe('Asia/Kolkata')
  })

  test('instants format in the tenant zone', () => {
    setTenantTimeZone('Asia/Kolkata')
    expect(fmtDate(NYE)).toBe('1 Jan 2027')
    expect(fmtDate(NYE.toISOString())).toBe('1 Jan 2027')
    expect(fmtDateTime(NYE)).toMatch(/^1 Jan 2027, 01:30/)
    expect(zoneLabel(NYE)).toBe('IST')
    setTenantTimeZone('UTC')
    expect(fmtDate(NYE)).toBe('31 Dec 2026')
  })

  test('missing or invalid instants give an empty string', () => {
    expect(fmtDate(null)).toBe('')
    expect(fmtDate(undefined)).toBe('')
    expect(fmtDate('')).toBe('')
    expect(fmtDate('not a date')).toBe('')
  })

  test('DATE columns render as stored in every zone', () => {
    for (const tz of ['Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Kiritimati', 'UTC']) {
      setTenantTimeZone(tz)
      expect(fmtDay('2026-12-01')).toBe('1 Dec 2026')
      expect(fmtDay('2026-12-01T00:00:00.000Z')).toBe('1 Dec 2026')
    }
    expect(fmtDay(null)).toBe('')
    expect(dayPart('garbage')).toBeNull()
  })

  test("today, quarter and weekday are the tenant's", () => {
    setTenantTimeZone('Asia/Kolkata')
    expect(todayISO(NYE)).toBe('2027-01-01')
    expect(tenantParts(NYE)).toEqual({ year: 2027, month: 1, day: 1, weekday: 5, quarter: 1 })
    setTenantTimeZone('UTC')
    expect(todayISO(NYE)).toBe('2026-12-31')
    expect(tenantParts(NYE).quarter).toBe(4)
  })

  test('calendar arithmetic', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addBusinessDays('2026-12-04', 3)).toBe('2026-12-09') // Fri -> Wed
    expect(daysBetween('2026-12-01', '2026-12-31T00:00:00.000Z')).toBe(30)
    setTenantTimeZone('Asia/Kolkata')
    expect(daysUntil('2027-01-01', NYE)).toBe(0)
    expect(daysUntil('2026-12-31', NYE)).toBe(-1) // already past in IST
  })

  test('dayStartISO: local midnight as a UTC instant, DST-safe', () => {
    setTenantTimeZone('Asia/Kolkata')
    expect(dayStartISO('2026-12-04')).toBe('2026-12-03T18:30:00.000Z')
    setTenantTimeZone('America/New_York') // DST starts 2026-03-08 at 02:00
    expect(dayStartISO('2026-03-08')).toBe('2026-03-08T05:00:00.000Z')
    expect(dayStartISO('2026-03-09')).toBe('2026-03-09T04:00:00.000Z')
    setTenantTimeZone('UTC')
    expect(dayStartISO('2026-12-04')).toBe('2026-12-04T00:00:00.000Z')
  })

  test('timeZoneOptions: modern ids, UTC and the current value are always offered', () => {
    const z = timeZoneOptions('Etc/GMT-14')
    expect(z).toContain('Asia/Kolkata')
    expect(z).not.toContain('Asia/Calcutta')
    expect(z).toContain('UTC')
    expect(z).toContain('Etc/GMT-14')
    expect([...z].sort()).toEqual(z)
  })
})
