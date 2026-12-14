import { withUnit } from './units'
test('percent attaches; other units get a space; no unit is the bare value', () => {
  expect(withUnit(95, '%')).toBe('95%')
  expect(withUnit(360, 'sec')).toBe('360 sec')
  expect(withUnit(3, null)).toBe('3')
  expect(withUnit(3, ' ')).toBe('3')
  expect(withUnit('95%', '%')).toBe('95%')
  expect(withUnit('\u2014', 'sec')).toBe('\u2014')
})
