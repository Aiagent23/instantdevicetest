"""Exercise the static site using isolated browser profiles and a loopback server.

Install playwright and axe-playwright-python for this review only. Pass chrome,
msedge, firefox or webkit as the first argument. Set AUDIT=1 to scan each page.
"""
import json
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None

try:
    import axe_playwright_python
except ImportError:
    axe_playwright_python = None

ROOT = Path(__file__).resolve().parents[1] / "public"


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class LocalLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.links = []
        self.h1_count = 0

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag.lower() == "h1":
            self.h1_count += 1
        if "id" in fields:
            assert fields["id"] not in self.ids, fields["id"]
            self.ids.add(fields["id"])
        for key in ("href", "src"):
            if key in fields:
                self.links.append(fields[key])


def check_links():
    documents = {}
    for path in ROOT.rglob("*.html"):
        parser = LocalLinks()
        parser.feed(path.read_text(encoding="utf-8"))
        assert parser.h1_count == 1, (path, "expected exactly one h1")
        assert "/assets/js/sidebar.js" in parser.links, (path, "missing shared navigation")
        documents[path] = parser
    for path, doc in documents.items():
        for link in doc.links:
            target = urlsplit(urljoin("/" + path.relative_to(ROOT).as_posix(), link))
            if target.scheme or target.netloc:
                continue
            file = ROOT / target.path.lstrip("/")
            if file.is_dir():
                file /= "index.html"
            assert file.is_file(), (path.name, link)
            if target.fragment:
                assert target.fragment in documents[file].ids, (path.name, link)


def check_mouse(page, url, chromium):
    page.goto(url + "/")
    page.goto(url + "/mouse/")
    pad = page.locator("#test-pad")
    count = lambda key: int(page.locator("#count-" + key).inner_text())
    pad.click()
    pad.click()
    assert count("primary") == 2, "two ordinary left clicks"
    pad.hover()
    page.mouse.down()
    page.mouse.down(button="right")
    assert page.locator(".is-held").count() == 2, "chord"
    page.mouse.up(button="right")
    page.mouse.up()
    # Simulate losing the release to the window border. A fresh trusted click
    # should count even if our previous held flag still exists.
    pad.dispatch_event("mousedown", {"button": 0, "buttons": 1})
    before = count("primary")
    pad.click()
    assert count("primary") == before + 1, "left press lost after missed release"
    for key, button in [("back", 3), ("forward", 4)]:
        pad.dispatch_event("mousedown", {"button": button, "buttons": 1 << button})
        pad.dispatch_event("mouseup", {"button": button, "buttons": 0})
        assert count(key) == 1, key
    if chromium:
        page.locator("#side-navigation-lock").click()
        session = page.context.new_cdp_session(page)
        bounds = pad.bounding_box()
        for key, mask in [("back", 8), ("forward", 16)]:
            for action in ["mousePressed", "mouseReleased"]:
                session.send("Input.dispatchMouseEvent", {
                    "type": action, "button": key, "buttons": mask if action == "mousePressed" else 0,
                    "clickCount": 1, "x": bounds["x"] + 20, "y": bounds["y"] + 20,
                })
            assert page.url.endswith("/mouse/") and count(key) == 2, key
        session.detach()
    page.locator("#reset-button").click()
    assert page.locator("#total-count").inner_text() == "0"


def check_mouse_modes(page, url):
    page.goto(url + "/mouse/")
    pad = page.locator("#test-pad")
    count = lambda key: int(page.locator("#count-" + key).inner_text())
    pad.click()
    before = count("primary")

    for profile, label in (("ergonomic", "Vertical / Ergonomic"), ("trackball", "Trackball")):
        page.select_option("#mouse-type", profile)
        assert page.locator("#mouse-type-badge").inner_text() == label
        assert count("primary") == before, "switching mouse type preserves measurements"

    page.select_option("#mouse-type", "gaming")
    assert page.locator("#gaming-mode-toggle").get_attribute("aria-pressed") == "true"
    assert "is-active" in page.locator("#gaming-mode-toggle").get_attribute("class")
    assert page.locator("#side-navigation-lock").get_attribute("aria-pressed") == "true"
    assert "is-active" in page.locator("#side-navigation-lock").get_attribute("class")
    game_on_color = page.locator("#gaming-mode-toggle").evaluate("e => getComputedStyle(e).backgroundColor")
    lock_on_color = page.locator("#side-navigation-lock").evaluate("e => getComputedStyle(e).backgroundColor")
    assert page.locator("#gaming-telemetry").is_visible()

    page.locator("#side-navigation-lock").click()
    assert page.locator("#side-navigation-lock").get_attribute("aria-pressed") == "false"
    assert "is-active" not in page.locator("#side-navigation-lock").get_attribute("class")
    assert page.locator("#side-navigation-lock").evaluate("e => getComputedStyle(e).backgroundColor") != lock_on_color
    page.locator("#gaming-mode-toggle").click()
    assert page.locator("#mouse-type").input_value() == "standard"
    assert "is-active" not in page.locator("#gaming-mode-toggle").get_attribute("class")
    assert page.locator("#gaming-mode-toggle").evaluate("e => getComputedStyle(e).backgroundColor") != game_on_color
    assert page.locator("#gaming-telemetry").is_hidden()
    assert count("primary") == before
    page.locator("#gaming-mode-toggle").click()
    assert page.locator("#side-navigation-lock").get_attribute("aria-pressed") == "true"
    assert "is-active" in page.locator("#side-navigation-lock").get_attribute("class")

    pad.dispatch_event("mousedown", {"button": 5, "buttons": 32})
    assert "button 5" in page.inner_text("#extra-button-summary")
    assert "1 presses" in page.inner_text("#extra-button-summary")

    # Pointerdown + compatibility mousedown + auxclick must count one locked side press.
    page.evaluate("""() => {
      const pad = document.querySelector('#test-pad');
      const pointer = new PointerEvent('pointerdown', {bubbles:true, cancelable:true, pointerType:'mouse', button:3, buttons:8});
      const pointerAllowed = pad.dispatchEvent(pointer);
      const mouse = new MouseEvent('mousedown', {bubbles:true, cancelable:true, button:3, buttons:8});
      pad.dispatchEvent(mouse);
      const auxiliary = new MouseEvent('auxclick', {bubbles:true, cancelable:true, button:3});
      pad.dispatchEvent(auxiliary);
      window.__sideLockWasEffective = !pointerAllowed && mouse.defaultPrevented && auxiliary.defaultPrevented;
    }""")
    assert page.evaluate("window.__sideLockWasEffective")
    assert count("back") == 1, "duplicate browser events count one side-button press"

    history_size = page.evaluate("history.length")
    page.locator("#side-navigation-lock").click()
    assert page.evaluate("history.length") == history_size, "the side lock does not add trapping history entries"
    page.locator('a[href="/mouse/double-click/"]').click()
    assert page.url.endswith("/mouse/double-click/"), "intentional links work with the side lock enabled"
    page.go_back()
    assert page.url.endswith("/mouse/"), "browser Back remains a normal navigation"
    page.go_forward()
    assert page.url.endswith("/mouse/double-click/"), "browser Forward remains a normal navigation"
    page.go_back()
    assert page.url.endswith("/mouse/"), "browser Back returns to the mouse test"

    page.locator("#reset-button").click()
    assert page.inner_text("#extra-button-summary").endswith("0 presses).")
    assert count("primary") == 0


def scan_routes(page, url, audit):
    findings = []
    axe = None
    if audit:
        if axe_playwright_python is None:
            raise RuntimeError("AUDIT=1 needs axe-playwright-python installed in the active Python environment")
        axe = Path(axe_playwright_python.__file__).parent / "axe.min.js"
    for path in sorted(ROOT.rglob("*.html")):
        route = "/" + path.relative_to(ROOT).as_posix().removesuffix("index.html")
        for theme in ("light", "dark"):
            page.set_viewport_size({"width": 320, "height": 760})
            response = page.goto(url + route)
            assert response.ok or response.status == 304, (route, response.status)
            switch = page.get_by_role("button", name="Dark mode")
            if switch.get_attribute("aria-pressed") != str(theme == "dark").lower():
                switch.focus()
                page.keyboard.press("Space")
            assert page.locator("html").get_attribute("data-theme") == theme
            if page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"):
                findings.append((route, theme, "horizontal overflow"))
            if audit:
                page.set_viewport_size({"width": 1280, "height": 800})
                page.add_script_tag(path=axe)
                violations = page.evaluate("""async () => (await axe.run(document, {
                  runOnly: {type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}
                })).violations.map(v => [v.id, v.nodes.map(n => n.target.join(' '))])""")
                if violations:
                    findings.append((route, theme, violations))
    print("Route findings:", json.dumps(findings), flush=True)
    assert not findings, "see route findings"


def check_labs(page, url):
    page.goto(url + "/keyboard/?flow=desk")
    assert "Step 2" in page.locator(".guide-banner").inner_text()
    page.click("#keyboard-arm")
    page.keyboard.down("a")
    page.keyboard.down("s")
    assert page.inner_text("#held-count") == "2"
    page.keyboard.press("Tab")
    assert page.inner_text("#held-count") == "0"
    page.keyboard.up("a")
    page.keyboard.up("s")
    page.click("#keyboard-reset")
    assert page.inner_text("#last-key-value") == "—"

    page.goto(url + "/keyboard/")
    page.click("#keyboard-arm")
    page.keyboard.press("a")
    assert "KeyA" in page.inner_text("#touched-keys")
    for profile, label, hide_numpad in (
        ("office", "Full-size / Office", False),
        ("gaming", "Gaming / Mechanical", False),
        ("tkl", "Tenkeyless (TKL)", True),
        ("compact", "Compact 60%", True),
        ("ergonomic", "Ergonomic / Split", False),
        ("laptop", "Laptop / Low-profile", False),
        ("mac", "Mac layout", False),
    ):
        option = page.locator(f'button[data-keyboard-profile="{profile}"]')
        option.click()
        assert option.get_attribute("aria-pressed") == "true", profile
        assert page.locator('.keyboard-profile-option[aria-pressed="true"]').count() == 1
        assert page.inner_text("#keyboard-profile-current") == label
        assert page.locator(".numpad-layout").is_hidden() == hide_numpad, profile
        assert "KeyA" in page.inner_text("#touched-keys"), "profile changes preserve the current run"
        assert page.inner_text("#max-held") == "1"
    assert page.locator('[data-key-code="MetaLeft"]').inner_text() == "⌘ Cmd"
    assert page.locator('[data-key-code="MetaRight"]').is_visible()
    assert page.locator('[data-key-code="ContextMenu"]').is_hidden()
    assert page.locator("#keyboard-profile-note").get_attribute("aria-live") == "polite"
    page.click("#keyboard-reset")
    assert page.inner_text("#max-held") == "0"

    page.goto(url + "/monitor/?flow=constructor")
    page.click("#pattern-next")
    # Wait through paint as well as the DOM event.
    color = page.locator("#pattern-screen").evaluate("""async e => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return [e.dataset.pattern, getComputedStyle(e).backgroundColor];
    }""")
    assert color == ["green", "rgb(0, 255, 0)"], color
    page.click("#pattern-hide")
    page.click("#pattern-restore")
    page.click("#frame-start")
    page.click("#frame-stop")
    page.goto(url + "/mouse/double-click/")
    page.click("#start-run")
    page.locator("#double-pad").click(click_count=2)
    page.click("#finish-run")
    assert page.inner_text("#observed-count") == "2"
    page.goto(url + "/mouse/scroll/")
    page.click("#scroll-down-start")
    for delta in (5, 5, -5):
        page.locator("#scroll-pad").dispatch_event("wheel", {"deltaY": delta})
    assert page.inner_text("#scroll-opposite") == "1"
    page.goto(url + "/mouse/cps/")
    page.select_option("#cps-duration", "1")
    page.click("#cps-arm")
    page.locator("#cps-pad").click(click_count=2)
    page.wait_for_function("document.querySelector('#cps-result').textContent === '2.00 CPS'")
    page.goto(url + "/mouse/movement-rate/")
    page.click("#movement-start")
    page.wait_for_function("document.querySelector('#movement-status').textContent.includes('Not enough')")
    page.goto(url + "/controller/")
    page.click("#controller-start")
    assert any(word in page.inner_text("#controller-status").lower() for word in ("no controller", "browser"))
    page.reload()
    page.evaluate("""() => {
      window.testPads = [{index:0, id:'Fixture', connected:true, mapping:'standard',
        axes:[0.06,0.08,0,0], buttons:Array.from({length:16}, (_,i)=>({value:i===6?0.5:0,pressed:false}))}];
      Object.defineProperty(navigator, 'getGamepads', {value:()=>window.testPads, configurable:true});
    }""")
    page.click("#controller-start")
    page.wait_for_function("document.querySelector('#stick-left-offset').textContent === '10.0%'")
    assert page.inner_text("#trigger-left") == "50%"
    page.click("#rest-start")
    page.wait_for_function("document.querySelector('#rest-left').textContent.includes('median 10.0%')")
    page.evaluate("window.testPads = []")
    page.wait_for_function("document.querySelector('#controller-start').disabled === false")
    assert page.inner_text("#selected-gamepad") == "No controller selected"
    page.goto(url + "/sound/")
    page.click('[data-channel="left"]')
    page.click("#speaker-stop")
    assert "stopped" in page.inner_text("#speaker-status").lower()
    # Deterministic permission denial. Never request the owner's real media.
    for route in ("microphone", "webcam"):
        page.goto(url + "/" + route + "/")
        page.evaluate("""() => { if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia =
          async () => { throw new DOMException('test', 'NotAllowedError'); }; }""")
        page.click("#media-start")
        assert any(s in page.inner_text("#media-status").lower() for s in ("denied", "support"))
        assert page.locator("#media-start").is_enabled()


def check_expansion(page, url):
    """Cover the post-phase navigation, profiles and local-only tools."""
    page.goto(url + "/controller/")
    profiles = page.locator(".profile-card")
    assert profiles.count() == 9, "all nine requested controller styles"
    for index in range(profiles.count()):
        profiles.nth(index).click()
        assert profiles.nth(index).get_attribute("aria-pressed") == "true"
        assert page.locator('.profile-card[aria-pressed="true"]').count() == 1
    assert "Sim gear" in page.locator("#profile-note").inner_text()

    page.set_viewport_size({"width": 320, "height": 760})
    page.goto(url + "/mobile/touch/")
    page.locator("#touch-surface").click()
    assert page.inner_text("#touch-taps") == "0", "a mouse click is not a touch contact"
    assert "intentionally not counted" in page.inner_text("#touch-status")

    trigger = page.get_by_role("button", name="Open navigation")
    trigger.click()
    sidebar = page.locator("#site-sidebar")
    assert sidebar.get_attribute("role") == "dialog"
    assert sidebar.get_attribute("aria-modal") == "true"
    sidebar.locator(".sidebar-close").focus()
    page.keyboard.press("Shift+Tab")
    assert page.evaluate("document.activeElement.textContent === 'Terms'")
    page.keyboard.press("Escape")
    assert "sidebar-drawer-open" not in page.locator("body").get_attribute("class")
    assert page.evaluate("document.activeElement.id === 'sidebar-trigger'")

    page.get_by_role("link", name="Orientation test").click()
    assert page.url.endswith("/mobile/orientation/")
    page.go_back()
    assert page.url.endswith("/mobile/touch/"), "browser Back returns to the previous tool"
    page.go_forward()
    assert page.url.endswith("/mobile/orientation/"), "browser Forward returns to the next tool"

    # The media and haptic controls must not request or start anything at page load.
    page.add_init_script("""() => {
      window.__mediaRequests = [];
      if (navigator.mediaDevices?.getUserMedia) {
        const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = constraints => {
          window.__mediaRequests.push(constraints);
          return original(constraints);
        };
      }
      window.__vibrationRequests = [];
      if (typeof navigator.vibrate === 'function') {
        const originalVibrate = navigator.vibrate.bind(navigator);
        Object.defineProperty(navigator, 'vibrate', { configurable: true, value: pattern => {
          window.__vibrationRequests.push(pattern);
          return originalVibrate(pattern);
        }});
      }
    }""")
    for route in ("dictaphone", "mirror"):
        page.goto(url + "/" + route + "/")
        assert page.evaluate("window.__mediaRequests.length") == 0, route + " requested media before Start"
    page.goto(url + "/mobile/vibration/")
    assert page.evaluate("window.__vibrationRequests.length") == 0, "vibration started without a button press"


def check_preferences(browser, url):
    with browser.new_context(has_touch=True, reduced_motion="reduce") as ctx:
        page = ctx.new_page()
        page.goto(url + "/mouse/")
        page.locator("#test-pad").tap()
        assert page.inner_text("#count-primary") == "0"
        page.locator("#test-pad").click()
        assert page.inner_text("#count-primary") == "1"
        page.goto(url + "/mobile/touch/")
        page.locator("#touch-surface").tap()
        assert page.inner_text("#touch-taps") == "1", "a touchscreen tap is counted as a touch contact"
        assert page.inner_text("#touch-max") == "1"
        assert page.inner_text("#touch-live-count") == "0 active contacts"
        page.get_by_role("button", name="Dark mode").click()
        page.goto(url + "/keyboard/")
        assert page.locator("html").get_attribute("data-theme") == "dark"
        if browser.browser_type.name == "webkit":
            # OS keyboard preferences control whether Tab includes hyperlinks.
            page.locator(".skip-link").focus()
        else:
            page.keyboard.press("Tab")
        assert page.locator(".skip-link").evaluate("e=>e===document.activeElement")
        page.keyboard.press("Enter")
        assert page.url.endswith("#main-content")
        page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('unavailable')}})")
        page.reload()
        page.get_by_role("button", name="Dark mode").click()
        assert page.locator("html").get_attribute("data-theme") == "dark"


def check_virtual_media(browser, url):
    """Chromium fixtures supply camera frames and sound without opening hardware."""
    with browser.new_context(permissions=["camera", "microphone"], forced_colors="active") as ctx:
        page = ctx.new_page()
        page.goto(url + "/monitor/")
        page.click("#pattern-next")
        assert page.locator("#pattern-screen").evaluate("e=>getComputedStyle(e).backgroundColor") == "rgb(0, 255, 0)"
        for route in ("webcam", "microphone"):
            page.goto(url + "/" + route + "/")
            page.evaluate("""() => {
              const media = navigator.mediaDevices;
              const capture = media.getUserMedia.bind(media);
              media.getUserMedia = async opts => {
                window.requested = opts;
                window.acquired = await capture(opts);
                return window.acquired;
              };
            }""")
            page.click("#media-start")
            page.wait_for_function("!document.querySelector('#media-stop').disabled")
            assert page.evaluate("window.acquired.getTracks().length") == 1
            if route == "webcam":
                assert page.evaluate("requested.audio") is False
                page.wait_for_function("document.querySelector('#camera-dimensions').textContent.includes('px')")
            else:
                assert page.evaluate("requested.video") is False
                page.wait_for_function("document.querySelector('#mic-level').textContent.includes('dBFS')")
            page.click("#media-stop")
            assert page.evaluate("acquired.getTracks().every(t=>t.readyState==='ended')")
            page.evaluate("""() => {
              navigator.mediaDevices.getUserMedia = () => new Promise(r => {
                window.resolveLate = () => r({getTracks:()=>[{stop:()=>window.lateStopped=true}]});
              });
            }""")
            page.click("#media-start")
            page.click("#media-cancel")
            page.evaluate("resolveLate()")
            assert page.evaluate("window.lateStopped === true")

        for route, start, stop in (
            ("dictaphone", "#record-start", "#record-stop"),
            ("mirror", "#mirror-start", "#mirror-stop"),
        ):
            page.goto(url + "/" + route + "/")
            page.evaluate("""() => {
              const media = navigator.mediaDevices;
              const capture = media.getUserMedia.bind(media);
              media.getUserMedia = async options => {
                window.requested = options;
                window.acquired = await capture(options);
                return window.acquired;
              };
            }""")
            page.click(start)
            page.wait_for_function(f"!document.querySelector('{stop}').disabled")
            assert page.evaluate("window.acquired.getTracks().length") == 1
            if route == "dictaphone":
                assert page.evaluate("requested.audio !== false && requested.video === false")
                page.wait_for_timeout(1100)  # Allow MediaRecorder to emit one data chunk.
                page.click(stop)
                page.wait_for_function("!document.querySelector('#recording-result').hidden")
                assert page.locator("#recording-download").get_attribute("href")
                page.click("#recording-discard")
                assert page.locator("#recording-result").is_hidden()
            else:
                assert page.evaluate("requested.audio === false && requested.video !== false")
                page.wait_for_function("document.querySelector('#mirror-size').textContent.includes('px')")
                page.click(stop)
            assert page.evaluate("window.acquired.getTracks().every(track => track.readyState === 'ended')")


def main():
    check_links()
    if len(sys.argv) > 1 and sys.argv[1] == "--links":
        print("Static HTML links, headings and shared navigation passed:", len(list(ROOT.rglob("*.html"))), "pages")
        return
    if sync_playwright is None:
        raise SystemExit("Install playwright==1.65.3 in the active Python environment to run browser checks. Use --links for dependency-free static checks.")
    if os.getenv("AUDIT") and axe_playwright_python is None:
        raise SystemExit("AUDIT=1 requires axe-playwright-python==0.1.10 in the active Python environment.")
    name = sys.argv[1]
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=ROOT)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}"
        try:
            with sync_playwright() as pw:
                if name in ("chrome", "msedge"):
                    browser = pw.chromium.launch(channel=name, args=["--use-fake-device-for-media-stream"])
                else:
                    browser = getattr(pw, name).launch()
                print(name, browser.version, flush=True)
                with browser.new_context(reduced_motion="reduce") as context:
                    page = context.new_page()
                    errors = []
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    check_mouse(page, url, name in ("chrome", "msedge"))
                    print("mouse checks passed", flush=True)
                    check_mouse_modes(page, url)
                    print("mouse mode and telemetry checks passed", flush=True)
                    scan_routes(page, url, bool(os.getenv("AUDIT")))
                    check_labs(page, url)
                    check_expansion(page, url)
                    check_preferences(browser, url)
                    if name in ("chrome", "msedge"):
                        check_virtual_media(browser, url)
                    assert not errors, errors
                browser.close()
        finally:
            server.shutdown()
        print("Browser checks passed", flush=True)


if __name__ == "__main__":
    main()
