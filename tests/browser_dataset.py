"""Exercise dataset uploads in real Chromium. Run with the Playwright version in test-dataset.yml."""

from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from math import hypot, isclose
import os
from pathlib import Path
import re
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
def demo_page(browser: Browser, url: str, touch=False):
    viewport = {"width": 390, "height": 844} if touch else {"width": 1360, "height": 900}
    context = browser.new_context(viewport=viewport, reduced_motion="reduce", has_touch=touch,
                                  is_mobile=touch, device_scale_factor=1)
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


def camera_frame(page: Page):
    """Wait for input/resize painting and fingerprint only the perspective, excluding controls."""
    return page.locator("#scene").evaluate("""async canvas => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      // Repeated reads from the application's canvas can switch Chromium's rendering backend.
      const sampler = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', {willReadFrequently: true});
      sampler.drawImage(canvas, 0, 0);
      const pixels = sampler.getImageData(0, 0, canvas.width, canvas.height);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', pixels.data));
      return [canvas.width, canvas.height, Array.from(digest).join(',')];
    }""")


def selection(page: Page):
    return page.locator("#seat-name, #distance, #angle, #posture").all_text_contents()


def keyboard_look(page: Page):
    scene = page.locator("#scene")
    baseline, position = camera_frame(page), selection(page)
    scene.press("ArrowRight")
    yaw = camera_frame(page)
    assert yaw != baseline, "Horizontal arrow did not turn the camera"
    scene.press("Home")
    assert camera_frame(page) == baseline, "Home did not restore the centered frame"
    scene.press("ArrowUp")
    assert camera_frame(page) not in (baseline, yaw), "Vertical arrow did not produce its own view"
    assert selection(page) == position, "Looking around changed the seat or its metrics"
    scene.press("Home")
    assert camera_frame(page) == baseline


def scene_center(page: Page):
    scene = page.locator("#scene")
    scene.scroll_into_view_if_needed()
    box = scene.bounding_box()
    assert box is not None
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def drag_view(page: Page, dx: int, dy: int):
    x, y = scene_center(page)
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + dx, y + dy, steps=4)
    page.mouse.up()


def test_head_look(page: Page):
    initial, position = camera_frame(page), selection(page)
    page.locator("#next").click()
    neighbor = camera_frame(page)
    page.locator("#previous").click()
    assert camera_frame(page) == initial

    drag_view(page, 75, 0)
    horizontal = camera_frame(page)
    assert horizontal != initial and selection(page) == position
    page.locator("#look-reset").click()
    assert camera_frame(page) == initial, "Reset did not restore the original canvas pixels"
    drag_view(page, 0, 52)
    vertical = camera_frame(page)
    assert vertical not in (initial, horizontal) and selection(page) == position
    size = page.viewport_size
    assert size is not None
    page.set_viewport_size({"width": 1024, "height": 768})
    assert camera_frame(page)[:2] != initial[:2], "Resize did not change the canvas dimensions"
    page.set_viewport_size(size)
    assert camera_frame(page) == vertical, "Resize lost the viewing direction"
    page.locator("#next").click()
    assert camera_frame(page) == neighbor, "Changing seat carried over the prior viewing direction"
    page.locator("#map .vm-pit").press("Enter")
    expect(page.locator("#seat-name")).to_have_text("Parterre")
    keyboard_look(page)
    page.locator("#cinema").click()
    expect(page.locator("#venue-name")).to_have_text("Cinema Iris")
    keyboard_look(page)


def test_touch_look(page: Page):
    x, y = scene_center(page)
    initial, position = camera_frame(page), selection(page)
    initial_scroll = page.evaluate("window.scrollY")
    cdp = page.context.new_cdp_session(page)
    try:
        for kind, dx, dy in (("touchStart", 0, 0), ("touchMove", 18, -16), ("touchMove", 55, -47)):
            cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x + dx, "y": y + dy, "id": 1}]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    finally:
        cdp.detach()
    assert camera_frame(page) != initial, "A native touch drag did not turn the camera"
    assert selection(page) == position
    assert abs(page.evaluate("window.scrollY") - initial_scroll) <= 1, "The canvas swipe scrolled the page"
    page.locator("#look-reset").tap()
    assert camera_frame(page) == initial


def test_pov_accessibility(page: Page):
    panel = page.locator("#view-panel")
    axe_path = os.environ.get("PALCO_AXE_PATH")
    if axe_path:
        page.add_script_tag(path=axe_path)
    for width in (375, 768, 1440):
        page.set_viewport_size({"width": width, "height": 900})
        panel.scroll_into_view_if_needed()
        controls = panel.get_by_role("button")
        for control in controls.all():
            expect(control).to_have_accessible_name(re.compile(r"\S"))
        for name in ("Guarda a sinistra", "Guarda a destra", "Guarda in alto", "Guarda in basso", "Ricentra vista"):
            expect(panel.get_by_role("button", name=name, exact=True)).to_be_visible()
        layout = panel.evaluate("""panel => {
          const viewport = document.documentElement;
          const bounds = panel.getBoundingClientRect();
          const buttons = Array.from(panel.querySelectorAll('button'), button => {
            const r = button.getBoundingClientRect();
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return {id: button.id, width: r.width, height: r.height, focusable: button.tabIndex >= 0,
                    inside: r.left >= Math.max(0, bounds.left) - 1 &&
                            r.right <= Math.min(viewport.clientWidth, bounds.right) + 1,
                    reachable: button.contains(hit)};
          });
          return {documentOverflow: viewport.scrollWidth - viewport.clientWidth,
                  panelOverflow: panel.scrollWidth - panel.clientWidth, buttons};
        }""")
        bad = [b for b in layout["buttons"] if not (b["inside"] and b["focusable"] and b["reachable"]
                                                     and min(b["width"], b["height"]) >= 24)]
        print(f"[POV {width}px] Overflow document/panel: {layout['documentOverflow']}/{layout['panelOverflow']}px; "
              f"buttons: {len(layout['buttons'])}; unusable: {bad}", flush=True)
        assert max(layout["documentOverflow"], layout["panelOverflow"]) <= 1 and not bad
        if axe_path:
            result = panel.evaluate("""async panel => {
              const audit = await axe.run(panel, {runOnly: {type: 'tag',
                values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']}});
              return {version: audit.testEngine.version, passes: audit.passes.length,
                      incomplete: audit.incomplete.map(r => r.id),
                      violations: audit.violations.map(r => ({rule: r.id, impact: r.impact,
                        nodes: r.nodes.map(n => ({target: n.target, reason: n.failureSummary}))}))};
            }""")
            print(f"[axe #view-panel {width}px] {json.dumps(result, ensure_ascii=False)}", flush=True)
            assert not result["violations"], f"axe found violations within #view-panel at {width}px"


def click_seat(page: Page, row: str, number: int):
    label = f"Fila {row}, posto {number}"
    seat = page.get_by_role("button", name=label, exact=True)
    seat.scroll_into_view_if_needed()
    report = seat.evaluate("""target => {
      const svg = target.closest('svg');
      const chairs = Array.from(svg.querySelectorAll('.vm-seat'));
      const bounds = node => {
        if (!node) return null;
        const {x, y, width, height} = node.getBoundingClientRect();
        return {x, y, width, height};
      };
      const hit = ({x, y}) => {
        const el = document.elementFromPoint(x, y);
        return el?.closest('.vm-seat')?.getAttribute('aria-label') || el?.tagName || null;
      };
      const reach = [];
      const detail = [];
      let requested;
      for (const seat of chairs) {
        const chair = seat.querySelector('.vm-chair');
        const name = seat.getAttribute('aria-label');
        const b = chair.getBBox();
        const point = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2)
          .matrixTransform(chair.getScreenCTM());
        const fromCTM = {x: point.x, y: point.y};
        const rect = bounds(chair);
        const fromBounds = {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2};
        const hitCTM = hit(fromCTM), hitBounds = hit(fromBounds);
        reach.push({seat: name, hitCTM, hitBounds});
        if (seat === target || detail.length < 3) {
          const box = seat.querySelector(':scope > rect[pointer-events="all"], :scope > rect');
          detail.push({seat: name, fromCTM, fromBounds, chairPx: rect, hitRectPx: bounds(box)});
        }
        if (seat === target) requested = {fromCTM, fromBounds, hitCTM, hitBounds};
      }
      return {requested, detail, reach, map: bounds(svg), viewport: {
        width: innerWidth, height: innerHeight, scrollX, scrollY, dpr: devicePixelRatio,
        visualWidth: visualViewport.width, visualHeight: visualViewport.height, scale: visualViewport.scale
      }};
    }""")
    centre = report["requested"]
    try:
        assert centre["hitCTM"] == label, f"Transformed chair centre hits {centre['hitCTM']}, expected {label}"
        assert centre["hitBounds"] == label, f"Client rect centre hits {centre['hitBounds']}, expected {label}"
        page.mouse.click(centre["fromCTM"]["x"], centre["fromCTM"]["y"])
        expect(page.locator("#seat-name")).to_have_text(f"Fila {row} · Posto {number}")
        expect(seat).to_have_attribute("aria-pressed", "true")
    except AssertionError:
        print(f"Hit test diagnostics for {label}: {json.dumps(report, ensure_ascii=False)}", flush=True)
        raise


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
    click_seat(page, "A", 1)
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
    if seats:
        first, last = venue["rows"][0], venue["rows"][-1]
        click_seat(page, first["label"], 1)
        if seats > 1:
            click_seat(page, last["label"], last["count"])
    if venue.get("pit"):
        pit, stage = venue["pit"], venue["stage"]
        border = page.locator("#map .vm-pit-border")
        border.scroll_into_view_if_needed()
        box = border.bounding_box()
        assert box is not None, "Parterre is outside the viewport"
        page.mouse.click(box["x"] + box["width"] * .25, box["y"] + box["height"] * .75)
        expect(page.locator("#seat-name")).to_have_text("Parterre")
        expect(page.locator("#posture")).to_have_text("In piedi")
        x, y = pit["x"] - .25 * pit["width"], pit["y"] + .25 * pit["depth"]
        for action in ("click", "ArrowUp"):
            if action == "ArrowUp":
                page.locator("#map .vm-pit").press("ArrowUp")
                y = max(pit["y"] - pit["depth"] / 2, y - .5)
            expected = hypot(x - stage["x"], y - stage["y"])
            text = page.locator("#distance").inner_text().removesuffix(" m").strip()
            measured = float(text.replace(".", "").replace(",", "."))
            assert abs(measured - expected) <= .15, f"{file.name}: {action} gave {measured} m, expected {expected:.2f} m"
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
                    keyboard_look(page)
            print("[Camera] Desktop mouse, keyboard, resize, seat change and touch gestures", flush=True)
            with demo_page(browser, url) as page:
                test_head_look(page)
            with demo_page(browser, url, touch=True) as page:
                test_touch_look(page)
            with demo_page(browser, url) as page:
                test_pov_accessibility(page)
        finally:
            browser.close()
    print(f"Verified {len(images)} PNG, {len(references)} source scales and {len(projects)} venue JSON files in Chromium.")


if __name__ == "__main__":
    main()
