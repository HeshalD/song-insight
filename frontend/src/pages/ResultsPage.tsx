import { useEffect, useId, useMemo, useRef, type ReactNode } from "react"
import { Link, Navigate, useLocation } from "react-router"
import { Check, X } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { parseAnalysisResult } from "@/lib/api"
import { loadResult } from "@/lib/result-storage"
import { clamp01 } from "@/lib/utils"

function resultFromState(state: unknown) {
  if (typeof state !== "object" || state === null || !("result" in state)) {
    return null
  }
  return parseAnalysisResult(state.result)
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <h2 id={id} className="text-sm font-bold tracking-widest uppercase">
        {children}
      </h2>
      <Separator className="bg-foreground" />
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0 space-y-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-medium break-words sm:text-3xl">
        {value ?? <span className="text-muted-foreground">Unknown</span>}
      </dd>
    </div>
  )
}

function Scale({
  label,
  hint,
  value,
}: {
  label: string
  hint: string
  value: number | null
}) {
  const labelId = useId()
  const formatted = value === null ? null : clamp01(value).toFixed(2)

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-4">
        <p id={labelId} className="text-lg font-medium">
          {label}
        </p>
        <p className="text-lg tabular-nums" aria-hidden={value !== null}>
          {formatted ?? <span className="text-muted-foreground">Unknown</span>}
        </p>
      </div>
      {value !== null && (
        <Progress
          value={clamp01(value) * 100}
          aria-labelledby={labelId}
          getValueLabel={() => `${formatted} out of 1`}
        />
      )}
      <div
        className="flex justify-between text-xs text-muted-foreground tabular-nums"
        aria-hidden="true"
      >
        <span>0</span>
        <span>1</span>
      </div>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
  )
}

export function ResultsPage() {
  const location = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)

  const result = useMemo(
    () => resultFromState(location.state) ?? loadResult(),
    [location.state]
  )

  // Move focus to the heading so screen readers announce the new page.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  if (!result) return <Navigate to="/" replace />

  const { recognized, song, audio, summary } = result
  const heading = recognized ? (song.title ?? "Unknown title") : "Song not recognised"
  const albumLine = [song.album, song.year?.toString()].filter(Boolean).join(", ")

  return (
    <>
      <title>{`${heading} | Song Insight`}</title>

      <article className="space-y-16">
        <header className="space-y-6">
          <Badge variant={recognized ? "default" : "outline"}>
            {recognized ? (
              <>
                <Check aria-hidden="true" /> Recognised
              </>
            ) : (
              <>
                <X aria-hidden="true" /> Not recognised
              </>
            )}
          </Badge>

          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-5xl leading-[0.95] font-bold tracking-tight break-words outline-none sm:text-7xl lg:text-8xl"
          >
            {heading}
          </h1>

          {recognized ? (
            <div className="space-y-2">
              {song.artist && (
                <p className="text-2xl sm:text-3xl">
                  <span className="sr-only">Artist: </span>
                  {song.artist}
                </p>
              )}
              {albumLine && (
                <p className="text-lg text-muted-foreground sm:text-xl">
                  <span className="sr-only">Album and year: </span>
                  {albumLine}
                </p>
              )}
            </div>
          ) : (
            <p className="max-w-xl text-lg text-muted-foreground sm:text-xl">
              We could not identify this recording, but here is what we heard.
            </p>
          )}
        </header>

        <section aria-labelledby="audio-heading" className="space-y-8">
          <SectionHeading id="audio-heading">Audio</SectionHeading>
          <dl className="grid grid-cols-1 gap-8 min-[420px]:grid-cols-2 lg:grid-cols-4">
            <Detail
              label="Tempo"
              value={audio.tempoBpm === null ? null : `${Math.round(audio.tempoBpm)} BPM`}
            />
            <Detail label="Key" value={audio.key} />
            <Detail
              label="Genre"
              value={audio.genre === null ? null : capitalise(audio.genre)}
            />
            <Detail label="Mood" value={audio.mood} />
          </dl>
        </section>

        <section aria-labelledby="feel-heading" className="space-y-8">
          <SectionHeading id="feel-heading">Feel</SectionHeading>
          <div className="grid gap-10 sm:grid-cols-2 sm:gap-12">
            <Scale
              label="Energy"
              hint="How intense and active the track feels."
              value={audio.energy}
            />
            <Scale
              label="Valence"
              hint="How positive the track sounds, from sad (0) to happy (1)."
              value={audio.valence}
            />
          </div>
        </section>

        {summary && (
          <section aria-labelledby="summary-heading" className="space-y-8">
            <SectionHeading id="summary-heading">Summary</SectionHeading>
            <p className="max-w-prose text-lg leading-relaxed whitespace-pre-line">
              {summary}
            </p>
          </section>
        )}

        <div className="border-t border-foreground pt-10">
          <Button asChild size="lg" className="w-full sm:w-auto">
            <Link to="/">Analyse another song</Link>
          </Button>
        </div>
      </article>
    </>
  )
}
