import { expect, it } from 'vitest'

import { getTripTimelineProgress } from './getTripTimelineProgress'

it('shows a newly assigned Trip as two completed and two pending stages without fake event metadata', () => {
  const result = getTripTimelineProgress('assigned', [])
  expect(result.map((item) => item.status)).toEqual([
    'created',
    'assigned',
    'intransit',
    'completed',
  ])
  expect(result.map((item) => item.state)).toEqual([
    'completed',
    'completed',
    'pending',
    'pending',
  ])
  expect(
    result.every((item) => item.dateTime === '' && item.author === ''),
  ).toBe(true)
})
it('preserves real event metadata and safely handles unknown status', () => {
  const records = [
    {
      status: 'created' as const,
      occurredAt: '2026-11-01T10:24:00+03:00',
      author: 'Алексей Петров',
      comment: '',
    },
  ]
  expect(getTripTimelineProgress('assigned', records)[0]).toMatchObject({
    dateTime: '01.11.2026 07:24',
    author: records[0].author,
  })
  expect(
    getTripTimelineProgress('custom', records).every(
      (item) => item.state === 'pending',
    ),
  ).toBe(true)
})

it('uses the latest real assignment event after resources are cleared and reassigned', () => {
  const records = [
    {
      status: 'assigned' as const,
      occurredAt: '2026-12-01T10:00:00Z',
      author: 'System',
    },
    {
      status: 'created' as const,
      occurredAt: '2026-12-02T10:00:00Z',
      author: 'System',
    },
    {
      status: 'assigned' as const,
      occurredAt: '2026-12-03T10:00:00Z',
      author: 'System',
    },
  ]
  expect(getTripTimelineProgress('assigned', records)[1].dateTime).toBe(
    '03.12.2026 10:00',
  )
  expect(
    getTripTimelineProgress('created', records).map(({ state }) => state),
  ).toEqual(['completed', 'pending', 'pending', 'pending'])
})
