export type { Vehicle } from './model/types'
export {
  useGetDirectoryVehiclesQuery,
  useSaveDirectoryVehicleMutation,
} from './api/directoryApi'
export type { VehicleInput, VehicleWrite } from './api/types'

export { getVehiclePage } from './api/mockSource'
export { useGetVehiclesSnapshotQuery } from './api/directoryApi'
export { hasMockVehicleWrites } from './api/mockSource'
