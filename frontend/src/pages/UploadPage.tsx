import { useEffect, useId, useRef, useState, type DragEvent } from "react"
import { useNavigate } from "react-router"
import { CircleAlert, FileAudio, Upload } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { REQUEST_TIMEOUT_MS } from "@/config"
import { analyzeSong, ApiError } from "@/lib/api"
import { ACCEPT_ATTRIBUTE, formatBytes, validateAudioFile } from "@/lib/files"
import { saveResult } from "@/lib/result-storage"
import { cn } from "@/lib/utils"

const TIMEOUT_MESSAGE = `The analysis took longer than ${Math.round(
  REQUEST_TIMEOUT_MS / 1000
)} seconds and was stopped. Try again.`

export function UploadPage() {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const dragDepth = useRef(0)

  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isAnalysing, setIsAnalysing] = useState(false)

  const requirementsId = useId()
  const fileErrorId = useId()
  const statusId = useId()

  // Cancel an in-flight request when leaving the page.
  useEffect(() => () => controllerRef.current?.abort(), [])

  // A file dropped outside the drop zone would otherwise open in the tab.
  useEffect(() => {
    const prevent = (event: Event) => event.preventDefault()
    window.addEventListener("dragover", prevent)
    window.addEventListener("drop", prevent)
    return () => {
      window.removeEventListener("dragover", prevent)
      window.removeEventListener("drop", prevent)
    }
  }, [])

  function selectFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setRequestError(null)

    if (files.length > 1) {
      setFile(null)
      setFileError("Choose one file at a time.")
      return
    }

    const candidate = files[0]
    const problem = validateAudioFile(candidate)
    if (problem) {
      setFile(null)
      setFileError(problem)
      return
    }

    setFileError(null)
    setFile(candidate)
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (isAnalysing) return
    dragDepth.current += 1
    setIsDragging(true)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.dataTransfer.dropEffect = isAnalysing ? "none" : "copy"
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setIsDragging(false)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepth.current = 0
    setIsDragging(false)
    if (!isAnalysing) selectFiles(event.dataTransfer.files)
  }

  async function handleAnalyse() {
    if (!file || isAnalysing) return

    const controller = new AbortController()
    controllerRef.current = controller
    let timedOut = false
    const timer = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, REQUEST_TIMEOUT_MS)

    setIsAnalysing(true)
    setRequestError(null)

    try {
      const result = await analyzeSong(file, controller.signal)
      saveResult(result)
      navigate("/results", { state: { result } })
    } catch (error) {
      // Aborted because the page was left: nothing to show.
      if (controller.signal.aborted && !timedOut) return

      if (timedOut) {
        setRequestError(TIMEOUT_MESSAGE)
      } else if (error instanceof ApiError) {
        setRequestError(error.message)
      } else {
        setRequestError("Something went wrong while analysing the file. Try again.")
      }
      setIsAnalysing(false)
    } finally {
      window.clearTimeout(timer)
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }

  return (
    <>
      <title>Song Insight</title>

      <div className="space-y-12">
        <div className="space-y-5">
          <h1 className="text-4xl leading-none font-bold tracking-tight sm:text-6xl">
            Analyse a song
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground sm:text-xl">
            Upload a recording. We try to identify it and describe its tempo,
            key, genre and mood.
          </p>
        </div>

        <div
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "flex flex-col items-center justify-center gap-8 border border-dashed border-foreground px-6 py-16 text-center transition-colors sm:py-24",
            isDragging && "border-solid bg-muted",
            isAnalysing && "border-muted-foreground text-muted-foreground"
          )}
        >
          <Upload aria-hidden="true" className="size-12" strokeWidth={1} />
          <div className="space-y-2">
            <p className="text-2xl font-medium sm:text-3xl">
              {isDragging ? "Release to add the file" : "Drop an audio file here"}
            </p>
            <p id={requirementsId} className="text-muted-foreground">
              WAV, MP3, M4A, OGG or FLAC, up to 8 MB
            </p>
          </div>
          <p className="text-sm text-muted-foreground" aria-hidden="true">
            or
          </p>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isAnalysing}
            onClick={() => inputRef.current?.click()}
            aria-describedby={`${requirementsId} ${fileErrorId}`}
          >
            {file ? "Choose a different file" : "Choose a file"}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT_ATTRIBUTE}
            hidden
            onChange={(event) => {
              selectFiles(event.target.files)
              // Allow picking the same file again after an error.
              event.target.value = ""
            }}
          />
        </div>

        <div id={fileErrorId} aria-live="assertive">
          {fileError && (
            <p className="flex items-start gap-3 border border-foreground px-4 py-3">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              <span>
                <span className="font-bold">This file cannot be used. </span>
                {fileError}
              </span>
            </p>
          )}
        </div>

        {file && (
          <Card>
            <CardContent className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <FileAudio
                  aria-hidden="true"
                  className="size-8 shrink-0"
                  strokeWidth={1}
                />
                <div className="min-w-0">
                  <p className="sr-only">Selected file:</p>
                  <p className="truncate text-lg font-medium" title={file.name}>
                    {file.name}
                  </p>
                  <p className="text-muted-foreground tabular-nums">
                    {formatBytes(file.size)}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="lg"
                className="w-full sm:w-auto sm:min-w-40"
                disabled={isAnalysing}
                aria-describedby={isAnalysing ? statusId : undefined}
                onClick={() => void handleAnalyse()}
              >
                {isAnalysing ? "Analysing" : "Analyse"}
              </Button>
            </CardContent>
          </Card>
        )}

        <div aria-live="polite">
          {isAnalysing && (
            <div className="space-y-4">
              <Progress value={null} aria-labelledby={statusId} />
              <p id={statusId} className="text-base">
                Analysing. The first request can take up to a minute.
              </p>
            </div>
          )}
        </div>

        {requestError && (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Error: analysis failed</AlertTitle>
            <AlertDescription>
              <p>{requestError}</p>
              <p>Select Analyse to try again, or choose a different file.</p>
            </AlertDescription>
          </Alert>
        )}
      </div>
    </>
  )
}
