// HTTP response bodies from docs/api/openapi.yaml, not transport errors.
export type ValidationDetail = {
  field: string
  code: string
  message: string
}

export type ApiError = {
  code: string
  message: string
  requestId?: string
  details?: ValidationDetail[]
}
