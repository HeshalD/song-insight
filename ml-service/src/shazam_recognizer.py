"""Song recognition via shazamio. The one and only recognizer used by the API."""
import logging
from dataclasses import dataclass
from typing import Any, Dict, Optional

from shazamio import Shazam

from demo import DEMO_TRACK, demo_mode

log = logging.getLogger(__name__)

_shazam: Optional[Shazam] = None


@dataclass
class RecognizedTrack:
    title: Optional[str]
    artist: Optional[str]
    album: Optional[str]
    year: Optional[int]
    genre: Optional[str]
    # Internal only: used as summarizer input, never put in an API response.
    lyrics: Optional[str] = None


def _get_shazam() -> Shazam:
    global _shazam
    if _shazam is None:
        _shazam = Shazam()
    return _shazam


def _song_metadata(track: Dict[str, Any], label: str) -> Optional[str]:
    """Find a metadata value (e.g. 'Album', 'Released') in the track's SONG section."""
    for section in track.get("sections", []):
        if section.get("type") == "SONG":
            for item in section.get("metadata", []):
                if item.get("title") == label:
                    return item.get("text")
    return None


def _parse_year(value: Any) -> Optional[int]:
    try:
        return int(str(value)[:4]) if value else None
    except ValueError:
        return None


def _lyrics(track: Dict[str, Any]) -> Optional[str]:
    for section in track.get("sections", []):
        if section.get("type") == "LYRICS":
            text = section.get("text")
            if isinstance(text, list):
                text = "\n".join(text)
            return text or None
    return None


async def recognize_file(path: str) -> Optional[RecognizedTrack]:
    """Return the matched track, or None if there is no match or Shazam is unreachable."""
    if demo_mode():
        return RecognizedTrack(**DEMO_TRACK)

    try:
        result = await _get_shazam().recognize(path)
    except Exception as exc:
        log.warning("Shazam recognition failed (%s)", type(exc).__name__)
        return None

    track = (result or {}).get("track")
    if not track:
        return None

    genre = (track.get("genres") or {}).get("primary")
    return RecognizedTrack(
        title=track.get("title"),
        artist=track.get("subtitle"),
        album=_song_metadata(track, "Album"),
        year=_parse_year(_song_metadata(track, "Released") or track.get("year")),
        genre=genre,
        lyrics=_lyrics(track),
    )
