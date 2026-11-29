# ISU ID Showcase

An unofficial, interactive 3D showcase of an Isabela State University (ISU) student ID card and lanyard. The page presents the ID through a cinematic, scroll-driven experience and includes an editor for customizing the sample card details.

> **Unofficial concept project.** This is not an official Isabela State University website, student portal, or ID issuance system. It is a visual demonstration only.

## Features

- **Cinematic Reveal Hero**: Pre-rendered, high-fidelity WebP scroll-scrubbed image sequence with responsive landscape (`1800×900`), medium (`1200×600`), and portrait (`600×1300`) frame sets and crisp card rendering.
- **Accurate Lanyard Hardware**: Side-release buckle with squeeze tabs and an authentic D-ring swivel clasp with a spring-gate hook modelled directly after reference specifications.
- **Upright End-Piece & Proportion Tuning**: Shortened 40 mm visible clip end-piece (`SLEEVE_LEN = 0.40`) sampling the middle 80% of the artwork so the ISU seal remains cleanly centered with hardware proportions aligned to physical mockups.
- **Interactive 3D ID Presentation**: Front and back inspection of the student ID card with dynamic lighting, realistic card materials, and motion blur.
- **Card Customization & Live Editing**: Edit the student name, number, college, emergency contact, address and birth date; the card, the details sheet and the 3D model update live, with character counters and format hints.
- **Safe Photo Upload**: JPEG, PNG, WebP, GIF or AVIF up to 10 MB. The real format is checked from the file's bytes, corrupt or tiny/huge images get a clear message, and valid photos are cropped and downscaled on-device (never uploaded) before use. Preview, replace and remove are built in.
- **Works without WebGL 2**: Devices that cannot run the 3D scenes get a flat card and lanyard page with the *same working editor*. A lost WebGL context is recovered in place without reloading the page.
- **Intro controls**: Play / pause / resume / replay / skip for the scroll-driven intro, plus a scroll-progress bar. The animation itself is unchanged.
- **Responsive & Accessible**: Full mobile/touch support, reduced-motion preferences (`prefers-reduced-motion: reduce`), and lazy-booting WebGL engine for optimized load performance.

## Preview

Open the built page in a modern web browser:

```text
dist/index.html
```

The project also includes a standalone artifact fragment named `dist/artifact.html`.

## Project Structure

```text
.
├── assets/
│   ├── animation/      # Pre-rendered hero frame sequences (desktop, md, pt)
│   ├── lanyard/        # Prepared lanyard artwork textures (seal, wordmark, clip, etc.)
│   └── raw/            # Vector sources, fonts, seal, and signature assets
├── src/
│   ├── art/            # ID card canvas artwork, bundled asset mappings, photo intake (photo.ts)
│   ├── engine/         # WebGL2 engine, shader pipelines, and 3D math utilities
│   ├── hero/           # Frame sequence controller and manifest loader
│   ├── scene/          # Procedural hardware, lanyard geometry, and scene graph
│   ├── story/          # Scroll timeline and camera choreography
│   ├── ui/             # HUD overlays, editor (editor.ts), intro controls (herobar.ts), toast
│   ├── main.ts         # Application entry point and orchestrator
│   ├── index.html      # HTML shell template
│   └── styles.css      # CSS styles and responsive layout
├── hero-bake/          # Standalone 3D scene, rigged hand, and frame baking pipeline (separate source tree; not part of the site build)
├── tools/              # Browser tests (test_*.py), screenshot and bake/encode scripts
│   └── testlib.py      # Shared test helpers (static server, Chrome launcher, fixtures)
├── dist/
│   ├── index.html      # Self-contained production build
│   └── assets/         # Deployed animation assets
├── build.mjs           # esbuild bundling and asset inlining pipeline
├── CHANGELOG.md        # Comprehensive history of changes and design iterations
├── HERO.md             # Technical documentation for hero sequence rendering
└── package.json        # Project metadata, scripts, and build dependencies
```

## Run Locally

No backend or database is required for the showcase.

1. Download or clone this repository.
2. Open `dist/index.html` in a modern browser, or run a local static web server:

```bash
npm run serve
```

## Build from Source

The source is written in TypeScript and bundled with esbuild to inline core resources into a high-performance distribution.

Install dependencies:

```bash
npm install
```

Run TypeScript type check:

```bash
npm run typecheck
```

Build the distribution package:

```bash
npm run build
```

The built output is output to `dist/index.html` alongside lazy-loaded animation frame sets in `dist/assets/animation`.

## Testing

The tests drive a real Chrome through Playwright (software WebGL, so no GPU is needed):

```bash
pip install playwright pillow       # once; then `playwright install chromium`, or set CHROME=/path/to/chrome
npm run build && npm test           # or: npm run check  (typecheck + build + tests)
```

| Test | Covers |
| --- | --- |
| `tools/test_hero.py` | Frame-sequence loading, lazy WebGL boot, failed-frame handling, reduced motion |
| `tools/test_editor.py` | Live redraw, validation, photo upload (valid, wrong type, corrupt, tiny, huge), remove, confirmed reset |
| `tools/test_modes.py` | No-WebGL flat fallback with working editor; context loss and restore without reload; photo in 3D |
| `tools/test_responsive.py` | 9 viewports (320 px phone to 1920 px, plus landscape phones) × 10 scroll positions: no overflow |
| `tools/test_a11y.py` | Intro controls, keyboard access, reduced motion, and axe WCAG A/AA audits when `axe-core` is installed (`npm i --no-save axe-core`) |

## Technologies

- **HTML5 & CSS3** (Custom Properties, Flexbox, Grid)
- **TypeScript & JavaScript** (ES2020)
- **WebGL 2.0** (PBR lighting, contact projection, dynamic shadows)
- **Canvas 2D API** (Procedural ID card rendering & texture generation)
- **esbuild** (Fast bundling & packaging)

## Disclaimer

This project is an independent, unofficial design and coding showcase. ISU names, marks, and related visual materials belong to their respective owners. This project is not affiliated with or endorsed by Isabela State University. Do not use the sample card as a real or valid student identification document.
