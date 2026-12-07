import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from mood_predictor import determine_mood, key_mode, mood_label  # noqa: E402


def valence(key):
    return determine_mood(bpm=120, loudness_rms=0.1, key=key)["valence"]


class ValenceTests(unittest.TestCase):
    def test_major_keys(self):
        # "a major" is the exact lowercase format pymusickit returns
        for key in ["a major", "A Major", "A major", "C# major", "Bb Major", "Amaj", "AM", "F\u266f major"]:
            self.assertEqual(valence(key), 1.0, key)

    def test_minor_keys(self):
        for key in ["a minor", "A Minor", "c# minor", "Bb minor", "Am", "A min", "E\u266d minor"]:
            self.assertEqual(valence(key), 0.0, key)

    def test_unknown_keys(self):
        for key in [None, "", "unknown", "n/a", "H major", 42]:
            self.assertEqual(valence(key), 0.5, key)

    def test_label_for_major_key(self):
        v = valence("a major")
        self.assertNotEqual(mood_label(0.3, v), "Sad / Calm")
        self.assertEqual(mood_label(0.3, v), "Relaxed / Calm")


if __name__ == "__main__":
    unittest.main()
