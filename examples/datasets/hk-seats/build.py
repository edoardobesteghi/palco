"""Generate the illustrative The Beats venue from Dennis Wu's pinned seat list."""
import base64
import csv
import hashlib
import json
from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

HERE = Path(__file__).resolve().parent
CSV = HERE / "source" / "ekcc-beats.csv"
CSV_SHA256 = "5b20d1e22902dfee004ae7421fea9f76f8b5c8097c729f73d9fe61f90637eb01"
COMMIT = "e028207110487d1e2e9cda2a75814fe20ccfc1b5"
REPOSITORY = "https://github.com/dennismywu/hkperf-venue-seats"
VENUE_URL = "https://www.ekcc.hk/en/hiring/the-beats/"
DOC_ROOT = "https://www.ekcc.hk/documents/venue_detail/hiring/the-beats/index"
TECH_URL = f"{DOC_ROOT}/TechInfo/ekcc-be-lfe.pdf"
CREDIT = "HK Venue Seats (hkperf-venue-seats), by Dennis Wu, CC BY 4.0"
LCSD = ("Seat facts compiled from the seating plan published by the Leisure "
        "and Cultural Services Department, HKSAR Government.")
WARNING = ("Schema illustrativo. Posizioni dei posti, passo, distanze di visione, "
           "dislivelli e palco sono ipotesi. La profondità della sala è quella "
           "della configurazione a pavimento libero.")
# The technical sheet reports 11 m wall-to-wall and 14.5 m with seats retracted.
WIDTH, DEPTH = 11.0, 14.5
SCALE = 64
SEAT_PITCH, ROW_PITCH, FIRST_ROW_Y = 0.48, 0.93, 5.2


def build_venue():
    if hashlib.sha256(CSV.read_bytes()).hexdigest() != CSV_SHA256:
        raise ValueError(f"{CSV.name} differs from the pinned input")
    raw_rows = defaultdict(list)
    with CSV.open(encoding="utf-8-sig", newline="") as stream:
        for record in csv.DictReader(stream):
            raw_rows[record["row"]].append(record)

    rows, public_seats = [], {}
    for index, (label, slots) in enumerate(raw_rows.items()):
        y = round(FIRST_ROW_Y + index * ROW_PITCH, 3)
        left = (WIDTH - (len(slots) - 1) * SEAT_PITCH) / 2
        public = [(round(left + i * SEAT_PITCH, 3), item)
                  for i, item in enumerate(slots) if item["management"] == "0"]
        # The two management slots are at the left of D. Preserve the empty space on that side.
        if any(abs(x2 - x1 - SEAT_PITCH) > 1e-6 for (x1, _), (x2, _) in zip(public, public[1:])):
            raise ValueError(f"Row {label} needs multiple uninterrupted seat runs")
        rows.append({"label": label, "a": {"x": public[0][0], "y": y},
                     "b": {"x": public[-1][0], "y": y}, "count": len(public),
                     "elevation": round(index * 0.16, 3)})
        public_seats[label] = [item for _, item in public]

    venue = {
        "name": "The Beats · Hong Kong (geometria illustrativa)",
        "kind": "concert", "width": WIDTH, "depth": DEPTH,
        "stage": {"x": WIDTH / 2, "y": 2.45, "width": 7.2, "depth": 2.0, "height": 0.65},
        "pit": None, "rows": rows,
        "provenance": {
            "credit": CREDIT, "lcsd_credit": LCSD, "license": "https://creativecommons.org/licenses/by/4.0/",
            "dataset": f"{REPOSITORY}/blob/{COMMIT}/data/ekcc-beats.csv",
            "source_metadata": f"{REPOSITORY}/blob/{COMMIT}/data/ekcc-beats.json",
            "venue": VENUE_URL, "plan_reference": f"{DOC_ROOT}/SeatsPlan-T5.pdf",
            "technical_reference": f"{TECH_URL}#page=2",
            "geometry_note": WARNING,
            "seat_numbering": "Palco usa numeri progressivi. In fila D il posto Palco 1 corrisponde al 3 stampato. I quattro W in fila A rappresentano spazi per sedie a rotelle."
        },
    }
    return venue, public_seats


def render_plan(venue, seats):
    def px(value):
        return round(value * SCALE)

    image = Image.new("RGB", (px(WIDTH), px(DEPTH)), "#faf9f5")
    draw = ImageDraw.Draw(image)
    ink, muted, accent = "#172e39", "#4b5c62", "#195f65"

    def label(x, y, value, size, color=ink, anchor="lm"):
        draw.text((px(x), px(y)), value, font=ImageFont.load_default(size=size),
                  fill=color, anchor=anchor)

    draw.rectangle((12, 12, image.width - 13, image.height - 13), outline="#d1d6d2", width=2)
    label(.42, .55, "The Beats", 29)
    label(WIDTH - .42, .55, "East Kowloon Cultural Centre  /  Hong Kong", 15, muted, "rm")
    stage = venue["stage"]
    cx, cy = stage["x"], stage["y"]
    dx, dy = stage["width"] / 2, stage["depth"] / 2
    draw.rounded_rectangle((px(cx - dx), px(cy - dy), px(cx + dx), px(cy + dy)),
                           radius=6, fill="#e1e9e7", outline=ink, width=2)
    label(cx, cy, "PALCO", 25, ink, "mm")
    label(.42, 4.52, "FILA", 12, muted)
    for row in venue["rows"]:
        row_id, y = row["label"], row["a"]["y"]
        label(.49, y, row_id, 17)
        for i, seat in enumerate(seats[row_id]):
            x = px(row["a"]["x"] + i * SEAT_PITCH)
            cy = px(y)
            color = accent if seat["wheelchair"] == "1" else ink
            draw.rounded_rectangle((x - 11, cy - 11, x + 11, cy + 11), radius=5,
                                   fill="#f3f5f2", outline=color, width=2)
            glyph = "W" if seat["wheelchair"] == "1" else seat["seat_number"]
            draw.text((x, cy), glyph, font=ImageFont.load_default(size=12), fill=color, anchor="mm")
    draw.line((px(.42), px(12.55), px(WIDTH - .42), px(12.55)), fill="#b9c9c7", width=1)
    label(.42, 12.94, "120 posti pubblici  /  W = spazio per sedia a rotelle", 17)
    label(.42, 13.42, "Schema illustrativo. Posizioni dei posti, quote e palco sono ipotesi.", 15, muted)
    label(.42, 13.96, "HK Venue Seats, Dennis Wu (CC BY 4.0) · dati LCSD, HKSAR Government", 14, muted)
    meta = PngImagePlugin.PngInfo()
    for key, value in {"Attribution": CREDIT, "Source": LCSD,
                       "URL": venue["provenance"]["dataset"],
                       "Licence": venue["provenance"]["license"], "Geometry": WARNING}.items():
        meta.add_itxt(key, value)
    image.save(HERE / "the-beats.png", pnginfo=meta)


def main():
    venue, seats = build_venue()
    render_plan(venue, seats)
    image = (HERE / "the-beats.png").read_bytes()
    venue["planImage"] = "data:image/png;base64," + base64.b64encode(image).decode("ascii")
    (HERE / "the-beats.palco.json").write_text(
        json.dumps({"version": 1, "venue": venue}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")


if __name__ == "__main__":
    main()
