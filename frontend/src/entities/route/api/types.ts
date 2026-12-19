import type { Route } from '../model/types'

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
