import { expect, it } from 'vitest'

import { formatTripDateTime, tripDateTime, tripInstant } from './tripDateTime'

it('converts Moscow wall time independently of the browser zone, across days and years', () => {
  expect(tripInstant('2026-12-10', '22:00')).toBe('2026-12-10T19:00:00.000Z')
  expect(tripInstant('2027-01-01', '01:00')).toBe('2026-12-31T22:00:00.000Z')
  expect(tripDateTime('2026-12-31T22:00:00Z')).toEqual({
    date: '2027-01-01',
    time: '01:00',
  })
  expect(formatTripDateTime('2026-12-01T10:00:00Z')).toBe('01.12.2026 13:00')
})

it('rejects invalid date input and formats invalid history honestly', () => {
  expect(() => tripInstant('invalid', '22:00')).toThrow()
  expect(() => tripInstant('2026-02-31', '22:00')).toThrow()
  expect(formatTripDateTime('invalid')).toBe('—')
})
