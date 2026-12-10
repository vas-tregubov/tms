const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || '/api'

export const config = {
  apiBaseUrl,
  mode: import.meta.env.MODE,
} as const
