export type Driver = {
  id: string
  code: string
  firstName: string
  lastName: string
  middleName?: string | null
  phone: string
  status: 'available' | 'unavailable'
}
