import type { RouteStatus } from '../model/types'

// HTTP contracts from docs/api/openapi.yaml; keep mock/UI models separate.
export type PointType = 'distribution-center' | 'logistics-point'

export type PointReference = {
  type: PointType
  id: string
}

export type PointSummary = PointReference & {
  name: string
}

export type CreateRouteRequest = {
  date: string
  startPoint: PointReference
  endPoint: PointReference
  startTime: string
  endTime: string
  comment?: string | null
}

// At least one editable field is required at runtime; omission retains a value.
export type UpdateRouteRequest = Partial<CreateRouteRequest>

export type RouteSummary = {
  id: string
  number: string
  date: string
  startPoint: PointSummary
  endPoint: PointSummary
  startTime: string
  endTime: string
  status: RouteStatus
}

export type RouteResponse = RouteSummary & {
  comment?: string | null
}

export type RouteListParams = {
  page?: number
  limit?: number
  search?: string
  dateFrom?: string
  dateTo?: string
  status?: RouteStatus
}

export type RouteListResponse = {
  items: RouteSummary[]
  total: number
  page: number
  limit: number
}

export type RouteStatusHistoryItem = {
  status: RouteStatus
  occurredAt: string
  author: string
  comment?: string | null
}

export type RouteStatusHistoryListResponse = Omit<
  RouteListResponse,
  'items'
> & {
  items: RouteStatusHistoryItem[]
}
