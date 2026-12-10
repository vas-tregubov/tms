export const TRIP_TIME_ZONE = 'Europe/Moscow'

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TRIP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export const tripDateTime = (timestamp: string) => {
  const parts = Object.fromEntries(
    formatter
      .formatToParts(new Date(timestamp))
      .map(({ type, value }) => [type, value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  }
}

export const formatTripDateTime = (timestamp: string): string => {
  if (!Number.isFinite(Date.parse(timestamp))) return '—'
  const value = tripDateTime(timestamp)
  return `${value.date.split('-').reverse().join('.')} ${value.time}`
}

// Resolve wall time in the business zone; never use the browser's local zone.
export const tripInstant = (date: string, time: string): string => {
  const wall = Date.parse(`${date}T${time}:00Z`)
  if (
    !Number.isFinite(wall) ||
    new Date(wall).toISOString().slice(0, 16) !== `${date}T${time}`
  )
    throw new Error('Invalid Trip date/time')
  let instant = wall
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const displayed = tripDateTime(new Date(instant).toISOString())
    const difference =
      wall - Date.parse(`${displayed.date}T${displayed.time}:00Z`)
    if (!difference) return new Date(instant).toISOString()
    instant += difference
  }
  throw new Error('This wall time does not exist in the Trip timezone')
}
