import { ANALYZE_URL } from "@/config"

export interface SongDetails {
  title: string | null
  artist: string | null
  album: string | null
  year: number | null
}

export interface AudioDetails {
  tempoBpm: number | null
  key: string | null
  genre: string | null
  /** 0 to 1 */
  energy: number | null
  /** 0 to 1 */
  valence: number | null
  mood: string | null
}

export interface AnalysisResult {
  recognized: boolean
  song: SongDetails
  audio: AudioDetails
  summary: string | null
}

/** An error whose message is safe to show to the user. */
export class ApiError extends Error {
  readonly status: number | null

  constructor(message: string, status: number | null = null) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/**
 * Turns an unknown value (gateway JSON, router state or sessionStorage) into
 * an AnalysisResult with every optional field set to null when missing.
 * Returns null when the value does not look like an analysis result at all.
 */
export function parseAnalysisResult(data: unknown): AnalysisResult | null {
  if (!isRecord(data)) return null
  if (typeof data.recognized !== "boolean" && !isRecord(data.audio)) return null

  const song = isRecord(data.song) ? data.song : {}
  const audio = isRecord(data.audio) ? data.audio : {}

  return {
    recognized: data.recognized === true,
    song: {
      title: text(song.title),
      artist: text(song.artist),
      album: text(song.album),
      year: num(song.year),
    },
    audio: {
      tempoBpm: num(audio.tempoBpm),
      key: text(audio.key),
      genre: text(audio.genre),
      energy: num(audio.energy),
      valence: num(audio.valence),
      mood: text(audio.mood),
    },
    summary: text(data.summary),
  }
}

function fallbackMessage(status: number): string {
  switch (status) {
    case 400:
      return "The file could not be analysed. Check that it is a valid audio file."
    case 413:
      return "The file is too large. The maximum size is 8 MB."
    case 415:
      return "This type of file is not supported. Use WAV, MP3, M4A, OGG or FLAC."
    case 502:
    case 503:
      return "The analysis service is not available right now. Try again in a moment."
    default:
      return `The server returned an error (HTTP ${status}).`
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = JSON.parse(await response.text())
    if (isRecord(body)) {
      const message = text(body.message)
      if (message) return message
    }
  } catch {
    // Not JSON (for example the dev proxy's own error page). Fall through.
  }
  return fallbackMessage(response.status)
}

/**
 * Uploads one audio file to POST /songs/analyze.
 * Throws ApiError for HTTP and network failures. If `signal` aborts, the
 * original AbortError is rethrown so the caller can tell it apart.
 */
export async function analyzeSong(
  file: File,
  signal?: AbortSignal
): Promise<AnalysisResult> {
  const body = new FormData()
  body.append("file", file, file.name)

  let response: Response
  try {
    response = await fetch(ANALYZE_URL, { method: "POST", body, signal })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(
      "Could not reach the analysis server. Check your connection and that the gateway is running, then try again."
    )
  }

  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response), response.status)
  }

  let data: unknown
  try {
    data = await response.json()
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError("The server sent a response that could not be read.")
  }

  const result = parseAnalysisResult(data)
  if (!result) {
    throw new ApiError("The server response did not contain an analysis.")
  }
  return result
}
