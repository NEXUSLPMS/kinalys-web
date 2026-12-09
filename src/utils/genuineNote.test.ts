import { isGenuineNote } from './genuineNote'

test('isGenuineNote (mirror of the API): real reasons pass, filler fails', () => {
  expect(isGenuineNote('Green at 80 is below the client SLA of 85 for this department.')).toBeNull()
  expect(isGenuineNote('These thresholds are unrealistic against the industry benchmark.')).toBeNull()
  for (const bad of ['', '   ', 'short', 'test test test test test', 'asdf asdf qwerty zxcv', 'aaaaaaaaaaaaaaaaaaaaaaaa a a a', 'not approved sorry ok']) {
    expect(isGenuineNote(bad)).toEqual(expect.any(String))
  }
})
