"""Check the delivered JSON and PNG against the original CSV and published capacity."""
import base64
import csv
import json
import unittest
from collections import Counter
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent


class TheBeatsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with (ROOT / "source/ekcc-beats.csv").open(encoding="utf-8-sig", newline="") as stream:
            cls.records = list(csv.DictReader(stream))
        cls.venue = json.loads((ROOT / "the-beats.palco.json").read_text(encoding="utf-8"))["venue"]

    def test_capacity_by_row_and_marks(self):
        public = [r for r in self.records if r["management"] == "0"]
        expected = Counter(r["row"] for r in public)
        self.assertEqual(len(self.records), 122)
        self.assertEqual(len(public), 120)
        self.assertEqual(sum(r["wheelchair"] == "1" for r in public), 4)
        self.assertEqual(expected, dict(A=11, B=16, C=15, D=14, E=15, F=16, G=15, H=18))
        self.assertEqual({r["label"]: r["count"] for r in self.venue["rows"]}, expected)

    def test_png_is_registered_to_seats_and_json(self):
        venue = self.venue
        prefix, encoded = venue["planImage"].split(",", 1)
        self.assertEqual(prefix, "data:image/png;base64")
        self.assertEqual(base64.b64decode(encoded), (ROOT / "the-beats.png").read_bytes())
        stage = venue["stage"]
        stage_front = stage["y"] + stage["depth"] / 2
        with Image.open(ROOT / "the-beats.png") as image:
            self.assertEqual(image.size, (int(venue["width"] * 64), int(venue["depth"] * 64)))
            for row in venue["rows"]:
                items = [r for r in self.records if r["row"] == row["label"] and r["management"] == "0"]
                a, b = row["a"], row["b"]
                self.assertLessEqual(0, a["x"])
                self.assertLess(a["x"], b["x"])
                self.assertLessEqual(b["x"], venue["width"])
                self.assertLess(stage_front, a["y"])
                self.assertEqual(a["y"], b["y"])
                self.assertLess(a["y"], venue["depth"])
                self.assertAlmostEqual((b["x"] - a["x"]) / (len(items) - 1), 0.48)
                self.assertGreaterEqual(row["elevation"], 0)
                for i, record in enumerate(items):
                    fraction = i / (len(items) - 1)
                    x = round((a["x"] + fraction * (b["x"] - a["x"])) * image.width / venue["width"])
                    y = round(a["y"] * image.height / venue["depth"])
                    expected_ink = (25, 95, 101) if record["wheelchair"] == "1" else (23, 46, 57)
                    self.assertEqual(image.getpixel((x - 11, y)), expected_ink)


if __name__ == "__main__":
    unittest.main()
