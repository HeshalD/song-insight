from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np

from extractors import analyze_all
from mood_predictor import determine_mood, mood_label

BASE_DIR = Path(__file__).resolve().parent.parent  # ml-service/
GENRE_MODEL_PATH = BASE_DIR / "models" / "genre_classifier.joblib"


@lru_cache(maxsize=1)
def get_genre_model():
    """Load the genre classifier once, on first use."""
    return joblib.load(GENRE_MODEL_PATH)


def predict_track(path):
    """
    Full analysis: genre, BPM, key, loudness, mood
    """
    analysis = analyze_all(path)
    model = get_genre_model()

    emb = np.array(analysis["embedding"]).reshape(1, -1)
    genre = model.predict(emb)[0]
    probs = model.predict_proba(emb)[0]
    top_probs = sorted(zip(model.classes_, probs), key=lambda x: x[1], reverse=True)[:5]

    mood = determine_mood(
        bpm=analysis["bpm"],
        loudness_rms=analysis["loudness_rms"],
        key=analysis["key"],
    )
    label = mood_label(mood["energy"], mood["valence"])

    return {
        "genre": str(genre),
        "top_probabilities": {str(c): float(p) for c, p in top_probs},
        "bpm": analysis["bpm"],
        "key": analysis["key"],
        "loudness_rms": analysis["loudness_rms"],
        "loudness_db": analysis["loudness_db"],
        "mood": {
            "energy": mood["energy"],
            "valence": mood["valence"],
            "label": label,
        },
    }
