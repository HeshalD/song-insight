"""Fixed canned results used when DEMO_MODE=1 (no network, no API key needed)."""
import os

DEMO_TRACK = {
    "title": "Demo Song",
    "artist": "Demo Artist",
    "album": "Demo Album",
    "year": 2020,
    "genre": "Pop",
}
DEMO_SUMMARY = (
    "A canned demo summary: this song is a placeholder used when DEMO_MODE=1. "
    "No recognition or language-model request was made."
)


def demo_mode() -> bool:
    return os.getenv("DEMO_MODE", "").strip().lower() in {"1", "true", "yes", "on"}
