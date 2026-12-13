const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

if (!apiBaseUrl) {
  throw new Error(
    'VITE_API_BASE_URL is required. Set it in frontend/.env.local or the build environment.',
  )
}

export const config = {
  apiBaseUrl,
  mode: import.meta.env.MODE,
} as const
