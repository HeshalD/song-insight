# src/mood_predictor.py
import numpy as np

# Simple rule-based mood determination
# Energy: based on BPM and loudness
# Valence (happiness): based on key (Major = positive, Minor = negative)
# You can later replace this with a trained ML model

def key_mode(key):
    """Return "major", "minor" or None (unknown) for a key string.

    pymusickit returns lowercase strings such as "a major" / "c# minor"; this also
    accepts "A Major", "Amaj", "Am", "A min", "Bb minor", "F#M" and similar.
    Anything it cannot parse (None, "", "unknown", "n/a") is None.
    """
    if not isinstance(key, str):
        return None
    k = key.strip().replace("♯", "#").replace("♭", "b")
    if len(k) < 2 or k[0].upper() not in "ABCDEFG":
        return None
    rest = k[1:]
    if rest[0] in "#b":
        rest = rest[1:]
    rest = rest.strip(" -_")
    # Case-sensitive only for the one-letter forms ("Am" minor vs "AM" major).
    if rest in ("M",) or rest.lower() in ("major", "maj"):
        return "major"
    if rest in ("m",) or rest.lower() in ("minor", "min"):
        return "minor"
    return None


def determine_mood(bpm, loudness_rms, key):
    """
    Returns energy and valence scores between 0 and 1
    """
    # Normalize BPM (assuming 40-200 bpm)
    energy_bpm = min(max((bpm - 40) / (200 - 40), 0), 1)
    
    # Normalize loudness (RMS)
    # RMS usually between 0.0 - 0.3 for normalized audio
    energy_loudness = min(max(loudness_rms / 0.3, 0), 1)
    
    # Combine to get energy (simple average)
    energy = (energy_bpm + energy_loudness) / 2.0

    # Determine valence (happiness) from key
    mode = key_mode(key)
    if mode == "major":
        valence = 1.0
    elif mode == "minor":
        valence = 0.0
    else:
        valence = 0.5  # unknown

    return {
        "energy": round(energy, 3),
        "valence": round(valence, 3)
    }

# Optional: simple mood label based on energy + valence
def mood_label(energy, valence):
    if energy > 0.6 and valence > 0.5:
        return "Happy / Energetic"
    elif energy > 0.6 and valence <= 0.5:
        return "Angry / Intense"
    elif energy <= 0.6 and valence > 0.5:
        return "Relaxed / Calm"
    else:
        return "Sad / Calm"
