export type CreateTripInput = {
  date: string
  endDate: string
  startTime: string
  endTime: string
  routeIds: string[]
  driverId: string
  vehicleId: string
  comment?: string | null
}
