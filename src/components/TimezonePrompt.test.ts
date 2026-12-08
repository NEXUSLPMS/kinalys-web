import { shouldPrompt } from './TimezonePrompt'
import { modernZone } from '../utils/dates'

describe('device-timezone prompt (W54)', () => {
  test('no prompt when the device matches the zone in use (incl. legacy ids)', () => {
    expect(shouldPrompt('Asia/Kolkata', 'Asia/Kolkata', null)).toBe(false)
    expect(shouldPrompt('Asia/Kolkata', 'Asia/Calcutta', null)).toBe(false)
  })
  test('prompts when the device differs and that zone was never declined', () => {
    expect(shouldPrompt('Asia/Dubai', 'Asia/Kolkata', null)).toBe(true)
  })
  test('a declined device zone is not asked again; a new device zone is', () => {
    expect(shouldPrompt('Asia/Dubai', 'Asia/Kolkata', 'Asia/Dubai')).toBe(false)
    expect(shouldPrompt('Europe/London', 'Asia/Kolkata', 'Asia/Dubai')).toBe(true)
  })
  test('no device zone, no prompt', () => {
    expect(shouldPrompt(null, 'Asia/Kolkata', null)).toBe(false)
  })
  test('modernZone maps legacy ids only', () => {
    expect(modernZone('Asia/Calcutta')).toBe('Asia/Kolkata')
    expect(modernZone('Asia/Dubai')).toBe('Asia/Dubai')
  })
})
