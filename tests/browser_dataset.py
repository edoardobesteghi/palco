"""Exercise dataset uploads in real Chromium. Run with the Playwright version in test-dataset.yml."""

from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from math import isclose
from pathlib import Path
from struct import unpack
from threading import Thread

from playwright.sync_api import Browser, Locator, Page, expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "examples"


class StaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, _format, *_args):
        pass


@contextmanager
def serve_app():
    handler = partial(StaticHandler, directory=ROOT / "dist")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            thread.join()


@contextmanager
def demo_page(browser: Browser, url: str):
    context = browser.new_context(viewport={"width": 1360, "height": 900}, reduced_motion="reduce")
    try:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.goto(url)
        expect(page.locator("#venue-name")).to_have_text("Arena Lumen")
        yield page
        assert not errors, f"Browser errors: {errors}"
    finally:
        context.close()


def mark_plan(page: Page, svg: Locator, x_fraction: float, y_fraction: float):
    """Use the displayed SVG transform, including letterboxing, for an actual pointer click."""
    x, y = svg.evaluate("""(svg, [x, y]) => {
      const box = svg.viewBox.baseVal;
      const mark = new DOMPoint(box.x + x * box.width, box.y + y * box.height);
      const screen = mark.matrixTransform(svg.getScreenCTM());
      return [screen.x, screen.y];
    }""", [x_fraction, y_fraction])
    page.mouse.click(x, y)


def check_render(page: Page):
    # Inspect rendered pixels using a fixed grid, independent of display scale and canvas size.
    colors = page.locator("#scene").evaluate("""canvas => {
      const {width, height} = canvas;
      const {data} = canvas.getContext('2d').getImageData(0, 0, width, height);
      const colors = new Set();
      for (let y = 0; y < height; y += Math.max(1, Math.floor(height / 30))) {
        for (let x = 0; x < width; x += Math.max(1, Math.floor(width / 30))) {
          const i = 4 * (y * width + x);
          if (data[i + 3]) colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
        }
      }
      return colors.size;
    }""")
    assert colors >= 16, f"Only {colors} distinct visible colors in the view"


def test_png(page: Page, file: Path, name: str, reference: dict | None):
    with file.open("rb") as stream:
        header = stream.read(24)
    assert header[:8] == b"\x89PNG\r\n\x1a\n" and header[12:16] == b"IHDR", file
    width, height = unpack(">II", header[16:24])
    if reference:
        assert (width, height) == (reference["width_px"], reference["height_px"])
        calibration = reference["calibration"]
        marks = [(x / width, y / height) for x, y in calibration["points_px"]]
        known_length = calibration["distance_m"]
        expected_width = width / reference["pixels_per_meter"]
        expected_depth = height / reference["pixels_per_meter"]
    else:
        # Plans without source scale still exercise the full operator workflow.
        marks = [(0.2, 0.4), (0.8, 0.4)]
        known_length = 12
        expected_width = 20
        expected_depth = expected_width * height / width
    page.get_by_role("button", name="Modifica sala").click()
    dialog = page.get_by_role("dialog")
    svg = dialog.locator('[data-id="svg"]')
    dialog.locator('input[type="file"]').set_input_files(file)
    status = dialog.get_by_role("status")
    expect(status).to_contain_text("Nuova pianta pronta")
    dialog.get_by_label("Nome sala").fill(name)
    dialog.get_by_label("Distanza nota (m)").fill(str(known_length))
    dialog.get_by_role("button", name="Segna due punti").click()
    for x, y in marks:
        mark_plan(page, svg, x, y)
    expect(status).to_have_text("Modifica registrata nella bozza.")

    dialog.get_by_role("button", name="File e posti").click()
    dialog.get_by_label("Posti", exact=True).fill("8")
    dialog.get_by_role("button", name="Disegna nuova fila").click()
    mark_plan(page, svg, 0.2, 0.72)
    mark_plan(page, svg, 0.8, 0.72)
    expect(status).to_have_text("Modifica registrata nella bozza.")
    dialog.get_by_role("button", name="Palco", exact=True).click()
    dialog.get_by_role("button", name="Segna il centro").click()
    mark_plan(page, svg, 0.5, 0.2)
    expect(status).to_have_text("Modifica registrata nella bozza.")
    dialog.get_by_role("button", name="Applica alla sala").click()
    expect(dialog).to_have_count(0)
    expect(page.locator("#status")).to_contain_text("Sala salvata in questo browser")

    page.reload()
    expect(page.locator("#venue-name")).to_have_text(name)
    expect(page.locator("#seat-name")).to_have_text("Fila A · Posto 4")
    expect(page.locator("#map .vm-seat")).to_have_count(8)
    expect(page.locator('#map image[href^="data:image/jpeg;base64,"]')).to_have_count(1)
    page.get_by_label("Gestisci file della sala").click()
    with page.expect_download() as downloading:
        page.get_by_role("button", name="Esporta sala (.json)").click()
    saved = json.loads(downloading.value.path().read_text(encoding="utf-8"))["venue"]
    # Pointer coordinates are rounded to physical pixels by the browser.
    for key, expected in (("width", expected_width), ("depth", expected_depth)):
        assert isclose(saved[key], expected, rel_tol=0.025), f"{file.name}: {key} {saved[key]} vs {expected} m"
    assert saved["stage"]["y"] < saved["rows"][0]["a"]["y"] and saved["pit"] is None
    # Aim at the drawn chair, not the content quad of a transformed SVG group.
    # A hit test also catches overlays that would intercept a spectator's click.
    seat = page.get_by_role("button", name="Fila A, posto 1", exact=True)
    seat.scroll_into_view_if_needed()
    x, y, hit_name = seat.evaluate("""seat => {
      const chair = seat.querySelector('.vm-chair');
      const box = chair.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      const target = document.elementFromPoint(x, y)?.closest('.vm-seat');
      return [x, y, target?.getAttribute('aria-label')];
    }""")
    assert hit_name == "Fila A, posto 1", f"Seat centre hits {hit_name} at ({x}, {y})"
    page.mouse.click(x, y)
    expect(page.locator("#seat-name")).to_have_text("Fila A · Posto 1")
    check_render(page)


def test_project(page: Page, file: Path, venue: dict):
    page.locator("summary[aria-label='Gestisci file della sala']").click()
    with page.expect_file_chooser() as chooser:
        page.get_by_role("button", name="Apri sala da file").click()
    chooser.value.set_files(file)
    expect(page.locator("#venue-name")).to_have_text(venue["name"])
    expect(page.locator("#status")).to_contain_text("Sala salvata in questo browser")
    page.reload()
    page.locator("#" + venue["kind"]).click()
    expect(page.locator("#venue-name")).to_have_text(venue["name"])
    seats = sum(row["count"] for row in venue["rows"])
    expect(page.locator("#map .vm-seat")).to_have_count(seats)
    expect(page.locator("#map .vm-pit")).to_have_count(int(bool(venue.get("pit"))))
    check_render(page)


def main():
    images = sorted(path for path in (EXAMPLES / "datasets").rglob("*") if path.suffix.lower() == ".png" and path.is_file())
    if not images:
        raise SystemExit("No PNG samples in examples/datasets/; refusing to pass an empty suite.")
    manifest_path = EXAMPLES / "datasets" / "floorplanqa" / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    references = {manifest_path.parent / sample["png"]: sample for sample in manifest["samples"]}
    assert references and references.keys() <= set(images), "Missing PNG for FloorplanQA scale checks"
    projects = []
    for path in sorted(EXAMPLES.rglob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and "venue" in data and "version" in data:
            projects.append((path, data["venue"]))

    with serve_app() as url, sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            for i, path in enumerate(images, start=1):
                print(f"[PNG {i}/{len(images)}] {path.relative_to(ROOT)}", flush=True)
                with demo_page(browser, url) as page:
                    test_png(page, path, f"Collaudo PNG {i:03d}", references.get(path))
            for path, venue in projects:
                print(f"[JSON] {path.relative_to(ROOT)}", flush=True)
                with demo_page(browser, url) as page:
                    test_project(page, path, venue)
        finally:
            browser.close()
    print(f"Verified {len(images)} PNG, {len(references)} source scales and {len(projects)} venue JSON files in Chromium.")


if __name__ == "__main__":
    main()
