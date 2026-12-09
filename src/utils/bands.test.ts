import { setBands, bandForScore, bandsFor, colorForScore, BAND_GREEN_MIN } from './bands'

// W6: a person's score is coloured by the bands the API resolved for them in the
// viewed cycle; else their department's (current cycle); else the org default.
test('resolved bands beat department id beat organisation default', () => {
  setBands({ default: { green: 88, amber: 72 }, departments: { ops: { green: 80, amber: 60 } } })
  expect(BAND_GREEN_MIN).toBe(88)
  expect(bandForScore(82, undefined)).toBe('amber')
  expect(bandForScore(82, 'ops')).toBe('green')
  expect(bandForScore(82, 'unknown-dept')).toBe('amber')
  expect(bandForScore(82, { green: 90, amber: 85 })).toBe('red')
  expect(bandsFor({ green: 50, amber: 60 } as any)).toEqual({ green: 88, amber: 72 }) // nonsense bands ignored
  expect(colorForScore(65, 'ops')).toBe('var(--k-warning-text)')
  setBands({ default: { green: 85, amber: 70 }, departments: {} })
})
