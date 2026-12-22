export type Vehicle = {
  id: string
  code: string
  registrationNumber: string
  type: string
  // Whole kilograms; fractional capacity is represented only by volume.
  maxWeightKg: number
  maxVolumeM3: number
  status: 'available' | 'unavailable'
}
