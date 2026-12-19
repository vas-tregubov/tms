export type { Route, RouteStatus } from './model/types'
export {
  useGetRoutesQuery,
  useGetAllAvailableRoutesQuery,
  useGetHttpRouteByIdQuery,
  useGetHttpRouteTimelineQuery,
  useGetRoutesByIdsQuery,
  useGetMockRoutesQuery,
  useGetRoutePointsQuery,
  useCreateRouteMutation,
  useUpdateRouteMutation,
  useGetRouteByIdQuery,
  useGetRouteTimelineQuery,
} from './api/routeApi'
export { ROUTE_STATUS_OPTIONS, getRouteStatusOption } from './lib/statusOptions'

export type { CreateRouteInput, UpdateRouteInput } from './api/types'
export type { RouteFormValues, RouteFormErrors } from './model/form'
export { default as RouteFormFields } from './ui/RouteFormFields'
export { validateRouteFormStep } from './lib/validateRouteFormStep'

export { ROUTE_FORM_STEPS } from './model/form'
export { getRouteFormChanges } from './lib/getRouteFormChanges'

export { getRouteTimelineProgress } from './lib/getRouteTimelineProgress'

export { default as RouteTimeHelp } from './ui/RouteTimeHelp'

// Temporary mock use-case boundary, not for UI consumers.
export { prepareMockRouteAssignment } from './api/mockRouteSource'

export type {
  CreateRouteRequest,
  PointReference,
  PointSummary,
  PointType,
  RouteListParams,
  RouteListResponse,
  RouteResponse,
  RouteStatusHistoryItem,
  RouteStatusHistoryListResponse,
  RouteSummary,
  UpdateRouteRequest,
} from './api/httpTypes'
