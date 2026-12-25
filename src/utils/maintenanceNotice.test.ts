import { currentNotice, noticeText, readDismissed, writeDismissed } from './maintenanceNotice'
import { setTenantTimeZone } from './dates'
import type { MaintenanceNotice } from '../api/client'

const w = (o: Partial<MaintenanceNotice>): MaintenanceNotice => ({
  id: 'a', kind: 'database', short_notice: false, in_progress: false,
  starts_at: '2026-12-26T22:00:00Z', ends_at: '2026-12-26T22:30:00Z', ...o,
})

beforeEach(() => setTenantTimeZone('Asia/Kolkata'))

test('phase: early more than 24 h ahead, final inside 24 h, running once started; ended windows drop out', () => {
  const win = w({})
  expect(currentNotice([win], new Date('2026-12-25T12:00:00Z'))?.phase).toBe('early')
  expect(currentNotice([win], new Date('2026-12-26T00:00:00Z'))?.phase).toBe('final')
  expect(currentNotice([win], new Date('2026-12-26T22:10:00Z'))?.phase).toBe('running')
  expect(currentNotice([win], new Date('2026-12-26T22:31:00Z'))).toBeNull()
  const later = w({ id: 'b', starts_at: '2026-12-28T22:00:00Z', ends_at: '2026-12-28T23:00:00Z' })
  expect(currentNotice([later, win], new Date('2026-12-25T12:00:00Z'))?.w.id).toBe('a')
})

test('text: in the organisation\'s timezone, scheduled vs unplanned, running', () => {
  const win = w({})
  expect(noticeText(win, 'early')).toBe('Kinalys will be unavailable on Sun, 27 Dec, 03:30\u201304:00 IST for scheduled database maintenance.')
  expect(noticeText(w({ short_notice: true, kind: 'server' }), 'final')).toContain('for unplanned server maintenance.')
  expect(noticeText(w({ kind: 'release' }), 'running')).toBe('Kinalys is under a platform update until 04:00 IST. Some pages may not load until then.')
  setTenantTimeZone('Europe/London')
  expect(noticeText(win, 'early')).toBe('Kinalys will be unavailable on Sat, 26 Dec, 22:00\u201322:30 GMT for scheduled database maintenance.')
})

test('dismissals are kept per user', () => {
  writeDismissed('u1', ['a:early'])
  expect(readDismissed('u1')).toEqual(['a:early'])
  expect(readDismissed('u2')).toEqual([])
})
