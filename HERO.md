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

The hero section is 1120vh. Everything before `HAND` (P = 0.484) is `src/hero/intro.ts`, a pure function of P (so reverse scrolling replays it exactly); after it the original flip / catch / toss / lanyard story runs unchanged (`toOld(P)` maps P to the old progress).

**Scene 1: mechanical assembly** (dark stage; the HUD switches to its dark tone, the title is held back until the lights come up)

| P | phase | what moves, and why |
|---|-------|---------------------|
| 0 - 0.03 | 01 Awakening | near-total darkness; a narrow beam widens, the centre lines and dial are drawn (technical markings, environment only); macro close-up |
| 0.025 - 0.135 | 02 Foundation | **Base** (the lettered ring) turns in with inertia; the **Weave Rope** closes clockwise in 16 segments that seat radially while the ring turns; the **Circle Rays** arrive in four paired stages (opposite sectors together) |
| 0.11 - 0.222 | 03 Central identity | **Book** rises (heavy, level); **Coat of Arms** slides down, **Landscapes** slide up into the shield; the **Leaf** emerges from the soil line (clip reveal); the **Gear** turns 135 degrees into mesh with slight backlash; the **Technology Element** node pairs slide in from both sides. Small registration rocks on arrival; camera push-ins on Book and Coat |
| 0.2 - 0.262 | 04 Torch and Flame | torch body slides home, then the flame ignites from its base; a warm light and a vignette emphasise the centre |
| 0.25 - 0.29 | 05 Laurel | both sprigs close in around the ring in three mirrored sections each (bottom to top) |
| 0.282 - 0.325 | 06 Final lock | rotational inertia of the ring settles, markings retire, one directional light sweep crosses the finished seal; held still |
| 0.315 - 0.36 | lights up | the dark veil lifts onto the Adam scene, the seal glides between the hands |

Motion classes: heavy structural parts use ease-in-out quartic (long slow start, soft stop); small parts use ease-out quartic (quick, decisive); rotating parts (base, rope ring, gear) turn with inertia; nothing overshoots or bounces. The camera (`.iCam`) starts at 1.55x on the upper-left of the seal, pulls back to 1x by P = 0.3; the beam and pool of light sit on a slower parallax layer.

**Scene 2: Creation of Adam** (P 0.33 - 0.40): baked frames (card absent); the hands enter and point at the seal without touching it; halo, float and motes are DOM.

**Scene 3: Transformation** (P 0.414 - 0.484): hands withdraw; circle -> card clip-path morph, iris reveal of the card face (drawn without its seal), 3D tilt to flat, the seal flies into its slot. At `HAND` the frame sequence's 3D card takes over (aligned within 2 px, `tools/test_intro.py`).

Baked frames: 13 intro frames (card hidden, `window.__intro = b`, baked progress `b`), 3 re-baked hand-off frames, old frames from p = 0.1 renumbered. `sb(b) = 0.33 + (b - 0.15) * 0.7` maps baked progress to hero progress; `tools/encode_intro.py --manifest-only` re-maps the manifest when timings change. Re-bake: `tools/bake_intro.py` (modes `i` and `o`), then `tools/encode_intro.py <bakeL> <bakeP>`.

**Seal anatomy and artwork.** Components follow the "Anatomy of the seal" in isu-visual-identity (it names 11 components, with no layout). The pieces are the pixels of `assets/raw/seal.png`, split by the label map `assets/raw/seal_parts.png` (made by `tools/seal_segment.py`); they recompose to the original (tested). Mapping on the shipped artwork: Weave Rope = gold rope; Base = the green lettered ring; Circle Rays; Torch and Flame = navy torch body + red flame; Book = open book (brown outline, pages); Coat of Arms = the shield outline and its striped field; Landscapes = hills and farmland grid inside the shield; Leaf = the sprout; Gear; Technology Element = the red nodes and wire; Laurel = the two sprigs. Limits: the shipped seal is the 1978 version (the 2026 official images are not reachable from the build environment) and the source PNG is only 512 px, so the macro close-up is soft; the camera zoom is capped at 1.55x for that reason. If layered SVGs of the 2026 seal become available, replace the label-map cut with them in `SPECS`.
