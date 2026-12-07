"""LLM summary of a song's meaning (OpenAI-compatible client pointed at OpenRouter).

This is the ONLY implementation of summarize_song. It is a plain sync function;
async callers should run it with asyncio.to_thread.
"""
import logging
import os
import re
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from openai import OpenAI

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

log = logging.getLogger(__name__)

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
# OpenRouter model ids are "<provider>/<model>"; a bare "gpt-3.5-turbo" is rejected.
DEFAULT_MODEL = "openai/gpt-3.5-turbo"
MAX_LYRICS_CHARS = 3000  # lyrics are prompt input only; keep the prompt bounded


def summarize_song(song_name: str, artist: str, lyrics: Optional[str] = None) -> Optional[str]:
    """Return a short summary of the song's meaning.

    Raises:
        RuntimeError: OPENAI_API_KEY is not set.
    Returns:
        The summary text, or None if the API call failed.

    `lyrics` is used only as extra context for the prompt and is never returned.
    """
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "OPENAI_API_KEY is not set. Copy .env.example to .env and fill it in, "
            "or run with DEMO_MODE=1."
        )
    model = (os.getenv("OPENAI_MODEL") or DEFAULT_MODEL).strip()
    base_url = (os.getenv("OPENAI_BASE_URL") or OPENROUTER_BASE_URL).strip()
    api_key = api_key.strip()

    prompt = (
        f'Summarize the meaning and themes of the song "{song_name}" by {artist}. '
        "Mention notable metaphors or messages. Keep it under 200 words."
    )
    if lyrics:
        prompt += (
            "\n\nLyrics, for context only (do not quote them back at length):\n"
            + lyrics[:MAX_LYRICS_CHARS]
        )

    try:
        client = OpenAI(api_key=api_key, base_url=base_url)
        response = client.chat.completions.create(
            model=model,
            messages=[
                {
                    "role": "system",
                    "content": "You are a knowledgeable music analyst who provides "
                    "insightful summaries of song meanings.",
                },
                {"role": "user", "content": prompt},
            ],
            max_tokens=300,
            temperature=0.7,
        )
        text = (response.choices[0].message.content or "").strip()
        if not text:
            log.warning("Song summary failed (model=%s): empty completion", model)
        return text or None
    except Exception as exc:
        msg = str(exc).replace(api_key, "[REDACTED]")
        msg = re.sub(r"'user_id': '[^']*'", "'user_id': '[REDACTED]'", msg)[:500]
        log.warning("Song summary failed (model=%s): %s: %s", model, type(exc).__name__, msg)
        return None
