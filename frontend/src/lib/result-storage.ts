import { parseAnalysisResult, type AnalysisResult } from "@/lib/api"

const STORAGE_KEY = "song-insight:last-result"

export function saveResult(result: AnalysisResult): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(result))
  } catch {
    // Storage can be full or blocked (private mode). Router state still works.
  }
}

export function loadResult(): AnalysisResult | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? parseAnalysisResult(JSON.parse(raw)) : null
  } catch {
    return null
  }
}
