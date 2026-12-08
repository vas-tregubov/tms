import type { Route } from '../model/types'
import type { RouteStatusHistoryItem } from './httpTypes'

export type RouteStatusRecord = RouteStatusHistoryItem

// Existing mock commands accept complete directory objects, not HTTP references.
export type RouteEditableFields = Pick<
  Route,
  'date' | 'startPoint' | 'endPoint' | 'startTime' | 'endTime' | 'comment'
>

export type CreateRouteInput = RouteEditableFields

export type UpdateRouteInput = {
  id: string
  changes: Partial<RouteEditableFields>
}
