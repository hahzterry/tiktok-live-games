#!/usr/bin/env python3
"""Pass-12 canvas-avatar proof + pilot screenshots.

Serves the repo over http, loads games at 540x960 ?sim=1 in headless
Chromium (swiftshader), injects events via TikLive.emit with a viewer
whose photoUrl is the local fixture tests/fixtures/test-pfp.png
(magenta/cyan/lime/orange quadrants), and saves:
  tests/screenshots/pass12/proof-pfp-<game>.png   (real-PFP path)
  tests/screenshots/pass12/pilot-<game>.png       (gift-flood state)
Pixel-checks proof shots for the fixture's magenta (255,0,229).

Run: ~/workspace/venv/bin/python tests/pass12-avatar-proof.py
"""
import functools, http.server, pathlib, threading
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "tests/screenshots/pass12"
OUT.mkdir(parents=True, exist_ok=True)
CHROME = str(pathlib.Path.home() / ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome")
PHOTO = "/tests/fixtures/test-pfp.png"

# game -> comment texts that spawn a named canvas entity for the viewer
PROOF = {
    "004-ball-vacuum": ["drop my ball"],
    "111-aquarium": ["fish"],
    "112-midnight-delivery": ["HAUNT"],
    "108-run-for-country": ["Brazil 🇧🇷"],
}
PILOT = ["004-ball-vacuum", "016-present-pile", "018-dance-stage",
         "026-santas-house", "081-moon-sweep", "115-territory-plus"]

INJECT = """([texts, photo, game]) => {
  const v = { name: 'PfpProof', photoUrl: photo };
  TikLive.emit({ type: 'join', viewer: v });
  texts.forEach((t, i) => TikLive.emit({ type: 'comment', viewer: v, text: t + ' ' + i }));
  if (game === '004-ball-vacuum') return; // comment ball only: no banner burial
  if (game === '108-run-for-country') {
    // second country so the race can start, then gift runners for PfpProof
    TikLive.emit({ type: 'comment', viewer: { name: 'Rival', photoUrl: '' }, text: 'India 🇮🇳' });
    TikLive.emit({ type: 'gift', viewer: { name: 'Rival', photoUrl: '' }, coins: 199, giftName: 'Rose' });
  }
  TikLive.emit({ type: 'follow', viewer: v });
  TikLive.emit({ type: 'gift', viewer: v, coins: 999, giftName: 'Lion' });
}"""
FLOOD = """() => {
  const names = ['Ava','Liam','Maya','Noah','Zoe','Ethan','Luna','Omar'];
  names.forEach((n, i) => {
    const v = { name: n, photoUrl: '' };
    TikLive.emit({ type: 'join', viewer: v });
    TikLive.emit({ type: 'comment', viewer: v, text: ['1','A','go','HAUNT','fish','Brazil 🇧🇷','left','me'][i] + ' ' + i });
    TikLive.emit({ type: 'gift', viewer: v, coins: 999, giftName: 'Lion' });
    TikLive.emit({ type: 'like', viewer: v, count: 50 });
  });
}"""


def magenta_pixels(path):
    im = Image.open(path).convert("RGB")
    return sum(1 for r, g, b in im.getdata() if r > 200 and g < 80 and b > 180)


def main():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME,
                                     args=["--use-gl=swiftshader", "--no-sandbox"])
        page = browser.new_page(viewport={"width": 540, "height": 960})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        for game, texts in PROOF.items():
            errors.clear()
            page.goto(f"{base}/games/{game}/index.html?sim=1")
            page.wait_for_timeout(1200)
            page.evaluate(INJECT, [texts, PHOTO, game])
            page.wait_for_timeout(900)   # let fixture image load into avatar cache
            page.evaluate(INJECT, [texts, PHOTO, game])  # re-emit so entity redraws with photo
            page.wait_for_timeout(3200 if game == "108-run-for-country" else 1600)
            shot = OUT / f"proof-pfp-{game}.png"
            page.screenshot(path=str(shot))
            print(game, "magenta_px=", magenta_pixels(shot), "pageerrors=", errors)
        for game in PILOT:
            errors.clear()
            page.goto(f"{base}/games/{game}/index.html?sim=1")
            page.wait_for_timeout(1200)
            page.evaluate(FLOOD)
            page.wait_for_timeout(1800)
            shot = OUT / f"pilot-{game}.png"
            page.screenshot(path=str(shot))
            print("pilot", game, "pageerrors=", errors)
        browser.close()
    srv.shutdown()


if __name__ == "__main__":
    main()
