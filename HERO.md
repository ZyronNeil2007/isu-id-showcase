# Hero image sequence

The landing hero is a pre-rendered, scroll-scrubbed frame sequence (no WebGL, no 3D hand at run time).

- Frames: `assets/animation/frame_000..059.webp` (1800x900, desktop), `md/` (1200x600), `pt/` (600x1300 portrait).
  Viewports narrower than 0.9 aspect use `pt`; small or low-end landscape use `md`.
- `src/hero/sequence.ts`: scroll progress -> frame (table in `manifest.generated.ts`), canvas draw on rAF only when the frame
  changes, nearest-first batched loading, off-screen pause, graceful missing frames, static fallback.
- The 3D engine (lanyard tour -> finale) is created lazily when the hero nears its end, and fades in over the last frame.
- Regenerate: `hero-bake/` holds the original 3D scene with the hand. `tools/bake.py` renders PNGs, `tools/encode_frames.py` encodes them.

## Short visible clip end-piece
The 20 × 50 mm end-piece artwork is shown as a short, near-square tab: `SLEEVE_LEN = 0.40` (world units, 1 = 100 mm) and the shader samples the middle 80 % of the texture (`0.1 + 0.8 * v`), so the seal stays centred; the outer ~5 mm top/bottom are tucked into the buckle and folded round the D-ring. The clasp sits 0.09 higher (`HW_RING_Y = -1.035`, `HANG_Y = 0.725`) so the badge hangs at the same world position as before. Hero frames were re-baked with this layout.

## "Creation of Adam" opening (p 0 – 0.14)
The hero opens as a reinterpretation of *The Creation of Adam*: at scroll 0 two mirror-image hands reach in from the left and right with extended index fingers, and the ISU card floats facing the viewer in the gap between the fingertips (small clear gap, nothing touches or overlaps it). Scrolling:
1. p 0 – 0.04: the hands close the last few millimetres; 0.04 – 0.11: they withdraw out of frame.
2. p 0.07 – 0.14: the card separates, lifts toward the camera and makes one full 3D turn (front, back, front).
3. p 0.08 – 0.14: the existing catching hand rises from below the frame and closes on the card at `HOVER_P = 0.14`.
4. From `HOVER_P` the original wind-up, flick, toss and spin run unchanged, so the hand-off into the showcase is exactly as before.
- The two hands follow the fresco: the left hand (Adam) is limp, wrist raised, fingers softly curled and drooping (`LIMP` pose); the right hand (God) has a straight index finger with the other fingers curled under (`POINT` pose). Both are the same hand mesh (the left is mirrored). Only the index finger and thumb are bent: bending the middle, ring or pinky tears the mesh's skin between the fingers (diagnosed by zeroing each finger's bend), so those three keep the sculpt's own relaxed curl.
- Poses and timing: `hero-bake/src/story/story.ts` (`sideHands`, `heroCardPose`, `handAt`, `FLIP_A`, `HOVER_P`); the reaching pose is `POINT` in `handRig.ts` (kept gentle: large finger curls tear the skin weights); `world.ts` draws extra hands (`Frame.hands2`). The camera starts closer (`dist` 4.7) and settles back to the original curve by p 0.17.
- Frames 0–16 are baked every 0.0125 of progress; frames 17+ keep the previous spacing (67 per set). Re-bake with `tools/bake.py` (offline, SwiftShader), then re-encode and update `src/hero/manifest.generated.ts`.
- The title beat now sits at the top (top right on wide screens, clear of the left hand) and fades by p 0.045 so the hands are not behind it. Reduced motion keeps the static hero (no frame sequence), so none of this plays there.


## V2: the ISU identity reveal (scroll story, hero progress P)

| P | scene | how it is made |
|---|-------|----------------|
| 0 - 0.125 | 1 Assembly | `src/hero/intro.ts`: the seal is cut into 8 pieces (weave rope, lettered ring, rays, left/right laurel, book + shield, gear + nodes, torch + flame) that arrive, rotate and lock in. DOM canvases, transforms only. |
| 0.125 - 0.17 | glide | the finished seal moves to the spot between the hands |
| 0.15 - 0.27 | 2 Creation of Adam | baked frames (card absent): the hands enter and point at the seal; halo, float and motes are DOM |
| 0.27 - 0.37 | 3 Transformation | hands withdraw; circle -> card clip-path morph, iris reveal of the card face, 3D tilt to flat, the seal travels into its slot |
| 0.37 - 1 | story | the 3D card in the frame sequence takes over (aligned within 2 px) and the original flip / catch / toss / lanyard runs unchanged (`toOld(P)` maps P to the old progress) |

The page section is 920vh (was 620vh): the old story keeps its scroll length. Frames: 13 intro frames (card hidden, `window.__intro = P`), 3 re-baked hand-off frames, old frames from p = 0.1 renumbered. Re-bake: `tools/bake_intro.py` (modes `i` and `o`) then `tools/encode_intro.py`.

**Seal artwork.** The pieces are the pixels of `assets/raw/seal.png` split by the label map `assets/raw/seal_parts.png` (made by `tools/seal_segment.py`); they recompose to the original (tested, max channel diff 1). The shipped seal is the 1978 version; the 2026 official seal with its 11 documented elements was not reachable, and a flattened image cannot be separated into all 11 (book, coat of arms, landscape and leaf stay together). If layered SVGs of the official seal become available, swap them in `PIECES` in `intro.ts`.
