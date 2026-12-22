export type LogisticsPoint = {
  id: string
  code: string
  name: string
  city: string
  address: string
  schedule: string
  status: 'available' | 'unavailable'
} & (
  | { latitude: number; longitude: number }
  | { latitude?: null; longitude?: null }
)
