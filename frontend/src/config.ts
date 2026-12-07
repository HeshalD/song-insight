/**
 * Base URL of the Song Insight gateway.
 *
 * Empty means "same origin": in development the Vite dev server proxies
 * /songs/* to http://localhost:9090 (see vite.config.ts), because the gateway
 * sends no CORS headers. To call a gateway elsewhere, set this to its origin,
 * for example "https://api.example.com" (that gateway must then allow CORS).
 */
export const API_BASE_URL = ""

export const ANALYZE_URL = `${API_BASE_URL}/songs/analyze`

/** Abort the analysis request after this long. */
export const REQUEST_TIMEOUT_MS = 130_000

/** Upload limit enforced by the gateway. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024

export const ALLOWED_EXTENSIONS = ["wav", "mp3", "m4a", "ogg", "flac"] as const
