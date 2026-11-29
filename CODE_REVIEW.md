# Code review: `improve/editor-fallback-a11y`

**Scope:** the 19 source files changed in `a1d5ec4..6080b4b` (editor, photo intake, `main.ts` boot/fallback/context recovery, hero controls, HUD ARIA, camera framing, CSS/HTML, tests). Generated files (`dist/`, `*.generated.ts`), `hero-bake/` and the untouched engine/scene code were not reviewed in depth.

**Method:** read every changed file, then tried to *break* each suspicion in a real Chrome (Playwright, software WebGL) before writing it down. Suspicions that did not reproduce are listed at the end, so nobody re-chases them.

**Verdict:** sound structure (token-guarded async photo handling, `AbortController` cleanup, epoch-guarded WebGL rebuild, no `innerHTML` anywhere in new code, so no injection surface). The review found **two real defects, both introduced by this branch and both fixed in the same follow-up commit**, plus a short list of open, lower-risk items.

---

## Fixed during this review

### 1. High: the Pause button could not pause on touch screens or with the Space key
`src/ui/herobar.ts` paused playback on any global `touchstart` / Space `keydown`. When the reader pressed the **Pause** button, that handler paused first, and then the button's own `click` toggled it straight back to *playing*.

- **Reproduced:** tap on a touch device: `scrollY 419 → 667` after pressing Pause. Space key: `403 → 650`. Label stayed "Pause" in both cases.
- **Impact:** phones (the main audience) could not stop the intro; also fails WCAG 2.2.2 (Pause, Stop, Hide). My earlier tests only used mouse clicks, which is why they passed.
- **Fix:** ignore those global "the reader took over" events when they originate inside `#herobar`.
- **Regression tests:** `tools/test_a11y.py` now covers Space and touch-tap (29/29 pass).

### 2. Medium: `tools/test_hero.py` had no assertions, so `npm test` could not fail on a broken hero
It only printed values and always exited 0, yet `npm test` and the README listed it as coverage.

- **Fix:** 8 real assertions (lazy loading, forward/backward scrubbing, GL on/off at the hero boundary, no errors, blocked-frames fallback, reduced motion). Removed a dead fourth block that computed a value it never used.
- **Verified by mutation:** with `seq.setProgress` disabled the suite fails (`FAIL scrubbing forward advances the frame`, exit 1); restored, 8/8 pass.

---

## Open findings

| # | Severity | Where | Finding |
|---|----------|-------|---------|
| 3 | Low–Medium | `src/engine/gl.ts` `updateTex` vs `tex` | `tex()` downsizes a source larger than `MAX_TEXTURE_SIZE`; `updateTex()` uploads the full-size canvas with `texSubImage2D`. Card canvases are 1632×2592 on desktop, so on a GPU limited to 2048 px the first upload works but **every live editor update would raise `INVALID_VALUE` and silently not appear** (GL errors don't throw). Not reproduced (the test GPU allows 8192). Fix: clamp the card-canvas scale to the GPU limit, or have `updateTex` apply the same downscale. |
| 4 | Low | `src/art/photo.ts` | Dimension limits are checked **after** `createImageBitmap` has decoded the image. A 16000×16000 PNG (256 MP, 270 KB on disk) was decoded and then rejected in 1.0 s without crashing this machine, but a weaker phone or a larger image could run out of memory first. Reading width/height from the PNG/JPEG/WebP header before decoding would remove the risk. |
| 5 | Low | `src/main.ts` | `window.__isu` (including `run`, `quality`, the editor and GL handles) and the `?test` flag ship in the production bundle. Harmless today, but it is a debugging surface; gate it behind `?test`. Pre-existing pattern, extended by this branch. |
| 6 | Low | `src/main.ts` `enterFallback` | When reached from context-loss timeout or 3D boot failure, it calls `scrollTo(0, 0)` and swaps the whole page, which is abrupt mid-scroll. The flat page also has no section nav (only the skip links). |
| 7 | Nit | `src/ui/editor.ts` | Dead code: `isBusy`, the `busy` field, `refresh()` and `dispose()` have no callers. |
| 8 | Nit | `src/ui/editor.ts` `flush()` | Shows "Preview updated" even when the redraw threw (the error is only logged). |
| 9 | Nit | `src/ui/editor.ts` `reset()` | `showModal()` throws `InvalidStateError` if the dialog is already open (only possible programmatically, since the modal blocks the UI), which would surface as an unhandled rejection from `void this.reset()`. |
| 10 | Nit | `src/main.ts`, `src/art/cardArt.ts` | Two copies of `loadImg`; the one in `main.ts` rejects with the raw `Event`. |
| 11 | Info | `tools/` | ~49 fixed `wait_for_timeout` sleeps and a 90-scenario responsive sweep: fine locally, a likely source of flakiness/slowness on CI. Tests cover Chrome with software WebGL only. |
| 12 | Info | `src/ui/editor.ts` | Format validation is deliberately soft (flags bad input but still draws it). Say so in the UI copy if that is the intended product behaviour. |

## Not verified

- **Safari and Firefox**, and real phones/GPUs. `<dialog>.showModal`, `createImageBitmap` options and the `window.confirm` fallback path were exercised only in Chrome (the fallback path not at all).
- **AVIF files whose major brand is not `avif`/`avis`** (for example `mif1`) would be rejected by the byte sniffer. A normally encoded AVIF was accepted; the `mif1` case is a hypothesis I had no encoder to test.
- Visual quality was checked from screenshots at 320, 375, 667×375, 768 and 1280 px; there was no pixel-diff regression suite.

## Suspicions tested and **disproved** (do not re-chase)

- *Huge-but-tiny-on-disk image crashes the tab:* rejected cleanly at 256 MP (see #4 for the remaining theoretical risk).
- *"Skip to card editor" focuses an off-screen field in the flat fallback:* it lands on screen (tested in a 500 px-tall window).
- *`aria-hidden` on the finale overlay (it contains a button) lets keyboard focus reach hidden controls:* a 30-stop Tab sweep found no focus on any hidden or `aria-hidden` element, and axe reports no WCAG 2.0/2.1 A/AA violations at 8 story positions.

## Final check

`npm run check` (typecheck + build + all five test files): see the run recorded in the commit that adds this file.
