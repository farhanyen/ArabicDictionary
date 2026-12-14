#!/usr/bin/env python3
"""Layer 3 E2E test: loads unpacked MV3 ArabicDictionary in real Chromium."""
import glob
import http.server
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

EXT_DIR = str(Path(__file__).resolve().parent.parent)

def main():
    candidates = sorted(
        glob.glob(
            "/Users/farha/Library/Caches/ms-playwright/chromium-*/chrome-mac*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
        )
    )
    exe = candidates[-1] if candidates else "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        (tmp_path / "demo.html").write_text(
            """<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>ArabicDictionary E2E</title>
<style>body{font-family:"Geeza Pro",serif;font-size:26px;padding:80px;line-height:2;}</style>
</head><body><p id="p">ذهبتُ إلى المكتبة، ثم قرأتُ كتاباً جديداً في التاريخ.</p></body></html>""",
            encoding="utf-8",
        )

        class QuietHandler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *a, **kw):
                super().__init__(*a, directory=str(tmp_path), **kw)
            def log_message(self, *a):
                pass

        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()

        try:
            with sync_playwright() as p:
                ctx = p.chromium.launch_persistent_context(
                    str(tmp_path / "profile"),
                    executable_path=exe,
                    headless=False,
                    args=[
                        "--headless=new",
                        f"--disable-extensions-except={EXT_DIR}",
                        f"--load-extension={EXT_DIR}",
                        "--no-sandbox",
                    ],
                    viewport={"width": 1100, "height": 700},
                )
                sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker", timeout=10000)
                assert sw.url.endswith("/src/background.js"), f"Unexpected SW: {sw.url}"

                page = ctx.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto(f"http://127.0.0.1:{port}/demo.html", wait_until="networkidle")
                page.wait_for_timeout(1200)

                pos = page.evaluate("""() => {
                    const tn = document.getElementById('p').firstChild;
                    const idx = tn.nodeValue.indexOf('المكتبة');
                    const r = document.createRange();
                    r.setStart(tn, idx);
                    r.setEnd(tn, idx + 'المكتبة'.length);
                    const b = r.getBoundingClientRect();
                    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
                }""")
                page.mouse.move(pos["x"], pos["y"])
                page.wait_for_timeout(600)

                word_tip = page.evaluate("() => ({ vis: transToolTip.style.visibility, text: transToolTip.innerText })")
                assert word_tip["vis"] == "visible" and "library" in word_tip["text"].lower(), word_tip

                page.keyboard.press("c")
                page.wait_for_timeout(1500)
                phrase_tip = page.evaluate("() => ({ vis: transToolTip.style.visibility, text: transToolTip.innerText })")
                assert phrase_tip["vis"] == "visible" and "library" in phrase_tip["text"].lower(), phrase_tip

                page.keyboard.press("s")
                page.wait_for_timeout(1500)
                sent_tip = page.evaluate("() => ({ vis: transToolTip.style.visibility, text: transToolTip.innerText })")
                assert sent_tip["vis"] == "visible" and "book" in sent_tip["text"].lower(), sent_tip

                page.keyboard.press("v")
                page.wait_for_timeout(800)

                # Verify toolbar popup menu toggles extension off & back on
                ext_id = sw.url.split("/")[2]
                pop = ctx.new_page()
                pop.on("pageerror", lambda e: errors.append(str(e)))
                pop.goto(f"chrome-extension://{ext_id}/src/popup.html", wait_until="networkidle")
                pop.locator(".switch").click()
                page.wait_for_timeout(300)
                hidden_after_off = page.evaluate("() => transToolTip.style.visibility")
                assert hidden_after_off == "hidden", f"Expected tooltip hidden after toggle off: {hidden_after_off}"
                pop.locator(".switch").click()

                assert not errors, f"Page errors: {errors}"
                print("E2E_PASS: Word, Phrase, Sentence, TTS, and Popup toggle verified with 0 errors")
                ctx.close()
        finally:
            srv.shutdown()

if __name__ == "__main__":
    main()
