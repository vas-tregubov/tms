export type DistributionCenter = {
  id: string
  code: string
  name: string
  city: string
  address: string
  status: 'available' | 'unavailable'
} & (
  | { latitude: number; longitude: number }
  | { latitude?: null; longitude?: null }
)
