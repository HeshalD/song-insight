# main.py
import asyncio
import logging
import uuid
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent.parent  # ml-service/
load_dotenv(BASE_DIR / ".env")

from demo import DEMO_SUMMARY, demo_mode  # noqa: E402
from shazam_recognizer import RecognizedTrack, recognize_file  # noqa: E402
from song_summarizer import summarize_song  # noqa: E402

log = logging.getLogger("moodlet")

UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}

app = FastAPI(
    title="Moodlet Audio Analysis API",
    description="Upload audio tracks and get genre, key, BPM, mood analysis, and song recognition.",
    version="1.0.0",
)

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For development only, restrict in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- response models ----------

class Mood(BaseModel):
    energy: float
    valence: float
    label: str


class SongResponse(BaseModel):
    """Shared response shape of /analyze/ and /recognize/.

    Fields that an endpoint does not produce (e.g. bpm for /recognize/) are null.
    """
    recognized: bool
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    year: Optional[int] = None
    genre: Optional[str] = None
    bpm: Optional[float] = None
    key: Optional[str] = None
    mood: Optional[Mood] = None
    summary: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    demo_mode: bool


# ---------- helpers ----------

async def save_upload(file: UploadFile) -> Path:
    """Validate an upload and save it under UPLOAD_DIR with a generated name.

    The client-supplied filename is only used to read the extension, which must be
    on the allowlist; it never becomes part of the path.
    """
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Unsupported file type")

    dest = UPLOAD_DIR / f"{uuid.uuid4().hex}{ext}"
    size = 0
    try:
        with open(dest, "wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=400, detail="File too large (max 10MB)")
                out.write(chunk)
    except BaseException:
        dest.unlink(missing_ok=True)
        raise
    return dest


async def recognize_and_summarize(path: Path) -> tuple[Optional[RecognizedTrack], Optional[str]]:
    """Shazam match plus LLM summary. Lyrics are used as summarizer input only."""
    track = await recognize_file(str(path))
    if track is None:
        return None, None

    if demo_mode():
        return track, DEMO_SUMMARY

    summary = None
    if track.title and track.artist:
        try:
            summary = await asyncio.to_thread(
                summarize_song, track.title, track.artist, track.lyrics
            )
        except RuntimeError as exc:  # missing API key: recognition still succeeds
            log.warning("Summary skipped: %s", exc)
    return track, summary


# ---------- endpoints ----------

@app.get("/health", response_model=HealthResponse, summary="Liveness check")
async def health():
    return HealthResponse(status="ok", demo_mode=demo_mode())


@app.post("/analyze/", response_model=SongResponse, summary="Analyze an audio track")
async def analyze(file: UploadFile = File(..., description="Upload an audio file (wav, mp3, m4a, ogg, flac; max 10MB)")):
    """Genre, BPM, key and mood from the audio itself, plus a Shazam match and summary."""
    path = await save_upload(file)
    try:
        # Imported here so /health and /recognize/ work without loading TensorFlow.
        from predict import predict_track

        try:
            analysis = await asyncio.to_thread(predict_track, str(path))
        except Exception:
            log.exception("Audio analysis failed")
            raise HTTPException(status_code=500, detail="Audio analysis failed")

        track, summary = await recognize_and_summarize(path)
        return SongResponse(
            recognized=track is not None,
            title=track.title if track else None,
            artist=track.artist if track else None,
            album=track.album if track else None,
            year=track.year if track else None,
            genre=analysis["genre"],
            bpm=analysis["bpm"],
            key=analysis["key"],
            mood=Mood(**analysis["mood"]),
            summary=summary,
        )
    finally:
        path.unlink(missing_ok=True)


@app.post("/recognize/", response_model=SongResponse, summary="Recognize a song using Shazam")
async def recognize(file: UploadFile = File(..., description="Upload an audio file (wav, mp3, m4a, ogg, flac; max 10MB)")):
    """Shazam match plus an LLM summary. bpm, key and mood are null here."""
    path = await save_upload(file)
    try:
        track, summary = await recognize_and_summarize(path)
        if track is None:
            return SongResponse(recognized=False)
        return SongResponse(
            recognized=True,
            title=track.title,
            artist=track.artist,
            album=track.album,
            year=track.year,
            genre=track.genre,
            summary=summary,
        )
    finally:
        path.unlink(missing_ok=True)
