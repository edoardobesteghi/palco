"""Rebuild four FloorplanQA examples from the adjacent original JSON files."""

import hashlib
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent
REVISION = "9ffb74c1c158104fa302baea8e18087d31906bcd"
SOURCE = "https://huggingface.co/datasets/OldDelorean/FloorplanQA-Layouts"
SCALE = 160  # pixels per metre on both axes
MARGIN = 24


def render(subset):
    sample = f"{subset}_0"
    original = (ROOT / f"{sample}.json").read_bytes()
    data = json.loads(original)
    if data["units"] != "meters":
        raise ValueError(f"{sample} requires data in metres")
    outline = data["room_boundary"]
    walls = [[segment["start"], segment["end"]] for segment in data["walls"]]
    objects = [item["points"] for item in data["objects"]]
    openings = data["openings"]
    shapes = [outline, *walls, *objects]
    shapes.extend(item["points"] for group in openings.values() for item in group)
    points = [p for shape in shapes for p in shape]
    left, right = min(p["x"] for p in points), max(p["x"] for p in points)
    bottom, top = min(p["y"] for p in points), max(p["y"] for p in points)

    def pixel(p):
        return (MARGIN + round((p["x"] - left) * SCALE),
                MARGIN + round((top - p["y"]) * SCALE))

    width = math.ceil((right - left) * SCALE) + 2 * MARGIN + 1
    height = math.ceil((top - bottom) * SCALE) + 2 * MARGIN + 1
    canvas = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(canvas)
    for shape in objects:
        draw.polygon([pixel(p) for p in shape], fill="#e9ebed", outline="#747d86", width=2)
    for line in walls:
        draw.line([pixel(p) for p in line], fill="#29313a", width=5)
    for group, color in (("windows", "#418ab0"), ("doors", "#ac7729")):
        for item in openings[group]:
            draw.polygon([pixel(p) for p in item["points"]], fill=color, outline=color)
    canvas.save(ROOT / f"{sample}.png")

    # All four outlines are axis-aligned rectangles with horizontal bottom edges.
    bottom_y = min(p["y"] for p in outline)
    edge = sorted((p for p in outline if p["y"] == bottom_y), key=lambda p: p["x"])
    start, end = edge[0], edge[-1]
    return {
        "id": sample, "subset": subset, "room_type": data["room_type"],
        "layout_id": data["layout_id"], "json": f"{sample}.json", "png": f"{sample}.png",
        "source_url": f"{SOURCE}/resolve/{REVISION}/layouts/{subset}/room_0.json",
        "source_sha256": hashlib.sha256(original).hexdigest(),
        "width_px": width, "height_px": height, "pixels_per_meter": SCALE,
        "calibration": {"points_px": [pixel(start), pixel(end)],
                        "distance_m": round(end["x"] - start["x"], 6)},
    }


if __name__ == "__main__":
    manifest = {
        "source_revision": REVISION, "license": "CC-BY-4.0",
        "samples": [render(subset) for subset in ("kitchen", "living_room", "bedroom", "hssd")],
    }
    (ROOT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
