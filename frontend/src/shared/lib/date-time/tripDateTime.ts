export const tripDateTime = (timestamp: string) => {
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  return {
    date: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`,
    time: `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`,
  }
}

export const formatTripDateTime = (timestamp: string): string => {
  if (!Number.isFinite(Date.parse(timestamp))) return '—'
  const value = tripDateTime(timestamp)
  return `${value.date.split('-').reverse().join('.')} ${value.time}`
}

// Form values are UTC wall time, independent of the browser's local zone.
export const tripInstant = (date: string, time: string): string => {
  const instant = new Date(`${date}T${time}:00.000Z`)
  if (
    !Number.isFinite(instant.getTime()) ||
    instant.toISOString().slice(0, 16) !== `${date}T${time}`
  )
    throw new Error('Invalid Trip date/time')
  return instant.toISOString()
}
