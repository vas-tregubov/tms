export type { LogisticsPoint } from './model/types'
export {
  useGetDirectoryLogisticsPointsQuery,
  useSaveDirectoryLogisticsPointMutation,
} from './api/directoryApi'
export type { LogisticsPointInput, LogisticsPointWrite } from './api/types'

export { getLogisticsPointPage } from './api/mockSource'
