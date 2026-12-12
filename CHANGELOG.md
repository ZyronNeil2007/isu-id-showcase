# ISU Student ID — Change Log

A cinematic, scroll-driven digital experience of the ISU student ID and lanyard.
TypeScript + esbuild, dependency-free WebGL2, six sections: **Reveal, Lanyard, Identity, Front & back, Details, Finale**.

Units used throughout: 1 world unit = 100 mm. Card = 0.54 × 0.86 × 0.0095. Lanyard space has its origin where the two strands meet, +y up, and the card hangs toward −y.

---

## 1. Initial build

- Built the site from the supplied CR80 card template and lanyard SVG, following the ISU Visual Identity (colors, seal, Montserrat / Poppins type). No invented branding.
- Six scroll-driven sections sharing one scroll timeline, responsive layout, HUD callouts and section navigation.
- Card, lanyard strap and end-piece textures come from the supplied artwork.
- Hardware was first modelled as an illustrative lobster clasp and a side-release buckle.

## 2. Hero realism and hand

- Replaced the simple hero with a realistic rigged hand: 16 bones, linear blend skinning, and HOLD / OPEN / RELAX poses driven by scroll (`poseFor(open, relax, flick)`).
- Added the hand-based reveal: the hand lifts the ID and then releases it to hang from the lanyard.
- Added a skin shader with contact projection against the card.

## 3. Performance optimization — image-sequence hero

- The Reveal section is now a pre-rendered, scroll-scrubbed **WebP image sequence**: 60 frames in 3 sets (large, medium, portrait), with static fallbacks.
- WebGL boots lazily, only for the later sections.
- Bake pipeline: `isu-bake` (full 3D scene including the hand) → `tools/bake.py` → `tools/encode_frames.py` → `node build.mjs`.
- Static posters are the p = 1.0 renders: 1920×960 landscape and 720×1560 portrait.
- Added `tools/test_hero.py` and `tools/shots.py` for verification.

## 4. Hand–ID interaction fix and realism pass

Scope: only the hand animation in the Reveal section.

- **Card is solid.** The card no longer reads as translucent in blur frames. Blur is now disabled for p ≤ 0.3 and a crisp card is drawn after the blur composite.
- **No intersections.** The first diagnosis (the index finger passing through the card) was wrong. The real problem was that the thumb and index wrapped correctly but the card sat too far up the hand. Fixed with a 25 mm card offset along the fingers and a retimed release.
- **Anatomy and skin.** Reworked finger wrap and grip, and added creases, nails, specular and rim lighting to the skin shader.
- **Verification.** Added collision checks (pierce and clearance) in `collide.ts`, plus `side.ts`, `rel.ts` and `handview.ts` for inspecting offsets. All frames were re-baked rather than patching CSS.

## 5. Lanyard hardware replacement

References: `muckup.jpg` (primary), `buckle.webp`, `D-Ring_Swivel_Clasp.png`.

- Added `src/scene/hardware.ts` with procedural geometry helpers (`loft`, `sweep`, `lathe`, `ellipsoid`, `smoothPath`, `finish`).
- **Side-release buckle** modelled from `buckle.webp`: loops, bars, body, side prongs, webbing and black plastic.
- **D-ring swivel clasp** modelled from `D-Ring_Swivel_Clasp.png`: flat-topped D-ring, swivel and spring-gate hook. The gate is flagged `jaw` and opens when pressed. Steel material is `[0.80, 0.81, 0.83]`, roughness 0.15, metal 1. A split ring holds the badge holder.
- Placement and scale follow `muckup.jpg`.
- Fixed a winding bug: the shader flips normals on back faces, so `finish()` now reverses triangle order as well as negating normals.
- New Lanyard-stop cameras for the buckle and the clasp. Updated the HUD anchors and the clasp callout text.
- The strap artwork, colors and branding were not touched.

## 6. Updated upright 20 × 50 mm clip end-piece

- Replaced `assets/raw/lanyard.svg` with the supplied updated SVG.
- `tools/render_lanyard.py` now renders the clip layer (region 105, 85, 20, 50) to `assets/lanyard/clip.png` (480×1200, portrait).
- The end-piece mesh is an upright slab (0.20 wide × SLEEVE_LEN × 0.034) using shader mode 1.
- Fixed a shader bug where a `//` comment swallowed the `else` branch of the end-piece texture sampling.

## 7. Short visible end-piece (latest)

The 20 × 50 end-piece was too long compared with the mockup crop (buckle → short seal tab → swivel hook → badge holder).

| Setting | Before | After |
|---|---|---|
| `SLEEVE_LEN` (visible length) | full 50 mm artwork length | **0.40** (40 mm) |
| Texture sampled | full 50 mm artwork | **middle 80 %** (`0.1 + 0.8 * v`), seal stays centred |
| Clasp / D-ring position | lower | **raised 0.09** (`HW_RING_Y = −1.035`) |
| `HANG_Y` / `RING_Y` | — | **0.725 / −1.035** (sum kept at −0.31) |

- The badge hangs at exactly the same world position as before.
- The outer ~5 mm of artwork at top and bottom is treated as tucked into the buckle and folded round the D-ring.
- All hero frames (large, medium, portrait, static posters) were re-baked with this layout.

## Publishing

- Published as an Artifact, currently **Version 7**.
- Each update republishes the same file with the 180 frame files (60 frames × 3 sets) so the link stays stable.
- Source zip: `isu-source.zip`, containing the site project and the hero bake pipeline, without `node_modules` or `dist`.

## Verification

- `tsc --noEmit` is clean.
- `tools/test_hero.py` reports no hero errors.
- Screenshots are taken with `WAIT=3000 python3 tools/shots.py` so the GL crossfade settles. Lanyard stops checked at p = 0.91 (buckle), 0.95 (whole tab) and 0.985 (clasp).

## Known limits

- Hardware is an illustrative model, because the supplied SVG defines only the fabric.
- Not tested on a physical device.
- Only the middle 40 mm of the 50 mm end-piece artwork is visible.

## Reliability, accessibility and responsive pass

**Fixed**
- **The editor did nothing.** `Editor.redraw()` was never called, so typing or uploading changed neither the 3D card nor the details sheet. Redraws are now batched per animation frame and repaint only the side that changed.
- **No usable editor without WebGL 2.** The flat fallback now mounts the same editor beside the cards.
- **Context loss reloaded the whole page.** It is now handled in place: the last hero frame stays up, a fresh engine is built when the context is restored, and the flat page is the last resort if it never is.
- The hidden editor could be reached with Tab. It is now `visibility:hidden` until shown.
- Tablet landscape (about 1024 px): the Front card was clipped and the Back card sat under the editor. The camera now pulls back just enough there; at 1280 px and wider the framing is identical to before.
- 320 px: nav pill overflowed by 2 px. Portrait phones: the hero title overlapped the baked hand. Landscape phones: the editor covered the cards.
- Axe: `aria-label` on a plain `div` (now `role="img"`). Light-theme muted text raised from 4.6:1 to 6.7:1.
- `<html lang>` was missing; the Google Fonts stylesheet blocked rendering (now non-blocking); the page 404'd on a favicon.

**Added**
- `src/art/photo.ts`: type sniffing from bytes, 10 MB / 64 px / 12000 px / 80 MP limits, EXIF-aware decode, centre-square crop and downscale to at most 900 px. Corrupt files are rejected (the `<img>` fallback is used only when `createImageBitmap` is missing, because it silently shows truncated files).
- Editor: counters, format hints for number / contact / birth date, photo preview with replace, remove and drag-and-drop, confirmed reset (native `<dialog>`), status line.
- Intro controls (play, pause, resume, replay, skip) built on the existing scroll position, so frames and timing are untouched; scroll-progress bar; "Skip to card editor" link; toast for non-blocking errors.
- Missing card artwork degrades to a blank piece instead of aborting boot; a failed font falls back to Arial.
- Inactive beats and callouts are `aria-hidden`; nav marks `aria-current`.
- Tests: `test_editor`, `test_modes`, `test_responsive`, `test_a11y`, shared `testlib.py`, `npm test` and `npm run check`. `test_hero.py` and `shots.py` no longer hard-code `/home/claude/isu`.

**Removed**
- `isu/`: a stale snapshot. All 225 files were byte-identical to their counterparts at the previous commit, it held nothing unique, and nothing referenced it. Recoverable from git history.


## Edge-to-edge
- Page draws under the status bar/notch and home indicator (`viewport-fit=cover` + iOS `black-translucent` status bar); UI text/buttons stay inside `env(safe-area-inset-*)`.
- `theme-color` now follows the scene (cream in light scenes, dark green in dark ones) instead of a fixed green bar; `html` background matches so overscroll shows no stray colour.
- Not verified on real iOS/Android devices (only Chrome emulation).
- Android follow-up: web app manifest (standalone) + icon so the installed app has no browser bars; `html` background now tracks the scene tone so no cream strip shows under the gesture bar in dark scenes. Browser-tab mode can never go under Chrome's own toolbar.

## Hero: "Creation of Adam" opening
- Scroll 0 shows two reaching hands with the card floating between the fingertips; on scroll the hands withdraw, the card flips, and the existing hand catches and tosses it (catch/toss unchanged). 67 frames per set (was 60). Title moved to the top of the frame and fades earlier.

## Hero V2: the ISU identity reveal
- Cinematic mechanical assembly of the seal on a dark stage (6 phases, per-component motion, camera, markings, torch light, final lock and light sweep), then the Creation of Adam with the seal, then the seal becomes the ID; the flip / catch / toss / lanyard are unchanged.
- Seal cut into 20+ pieces following the documented anatomy (Book, Coat of Arms, Landscapes, Leaf, Gear, Technology Element, Torch, Flame, Laurel sections, rope and ray segments).
- Hero section 620vh -> 1120vh; new frames (card-free intro), `src/hero/intro.ts`, `tools/test_intro.py`.
