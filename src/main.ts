// App entry: boot (fonts, images, GL, textures), scroll loop, resize, fallback, editor and details wiring.
import { GL } from './engine/gl';
import { World, Textures } from './scene/world';
import { Story, Inputs, ITEMS } from './story/story';
import { Hud } from './ui/hud';
import { DEFAULT_CARD, CardImages, loadCardImages, loadFonts, makeCanvas, drawFront, drawBack, CARD_W, CARD_H } from './art/cardArt';
import { Editor, Sides } from './ui/editor';
import { HeroBar } from './ui/herobar';
import { toast } from './ui/toast';
import { clamp } from './engine/math';
import { FrameSequence, pickSet, SeqState } from './hero/sequence';
import { HeroIntro, toOld, darkness, S1 as HERO_S1, HAND as HERO_HAND } from './hero/intro';
import { A } from './art/assets.generated';
import { MANIFEST } from './hero/manifest.generated';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const qs = new URLSearchParams(location.search);
const TEST = qs.has('test');
const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
const HQ = qs.has('hq');                                    // offline baking: full-quality textures
const mobile = !HQ && (matchMedia('(max-width: 820px)').matches || /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent));
const lowEnd = mobile || ((navigator as any).deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
const SECTION_IDS = ['reveal', 'lanyard', 'identity', 'frontback', 'details', 'final'];

const setProgress = (v: number) => { const b = document.getElementById('ldBar'); if (b) b.style.width = (v * 100).toFixed(0) + '%'; };
const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
const idle = () => new Promise<void>(r => setTimeout(r, 0));

/** scroll to a representative moment of a section (the story is one long scroll) */
export function goTo(k: string) {
  const tops: Record<string, number> = {};
  for (const id of SECTION_IDS) { const el = document.getElementById(id); if (el) tops[id] = el.getBoundingClientRect().top + scrollY; }
  const vh = innerHeight, h = (id: string) => document.getElementById(id)?.offsetHeight ?? 0;
  const y = k === 'top' ? 0 : k === 'details' ? tops.details : k === 'final' ? tops.final + (h('final') - vh) * 0.9
    : k === 'reveal' ? tops.reveal + h('reveal') * 0.98
    : k === 'editor' ? tops.frontback + (h('frontback') - vh) * 0.6      // where the editor panel is open
    : tops[k] + 2;
  scrollTo({ top: Math.max(0, y), behavior: reducedMQ.matches ? 'auto' : k === 'editor' ? 'auto' : 'smooth' });
  if (k === 'editor') { let n = 0; const t = setInterval(() => { const f = document.getElementById('f-name'); if ((f && getComputedStyle(document.getElementById('editor')!).visibility === 'visible') || ++n > 30) { clearInterval(t); f?.focus({ preventScroll: true }); } }, 60); }
}

function wireStatic() {
  for (const [id, key] of [['brandSeal', 'cardSeal'], ['footSeal', 'cardSeal'], ['dSeal', 'lan_seal'], ['dFlame', 'lan_flame'], ['dOrn', 'lan_ornament'], ['dWord', 'lan_wordmark'], ['dWord2', 'lan_wordmark']] as const) {
    const el = document.getElementById(id) as HTMLImageElement | null; if (el) el.src = A[key];
  }
  document.querySelectorAll<HTMLElement>('[data-go]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); goTo(b.dataset.go!); }));
}

/** design-details sheet: the highlight boxes are built once; the mini cards are repainted only when their side changes */
function buildDetailBoxes() {
  for (const [id, side] of [['mFront', 0], ['mBack', 1]] as const) {
    const host = $(id); host.querySelectorAll('.bx').forEach(n => n.remove());
    for (const it of ITEMS) if (it.side === side) {
      const b = document.createElement('div'); b.className = 'bx'; b.title = it.title;
      b.style.cssText = `left:${(it.rect[0] / CARD_W * 100).toFixed(2)}%;top:${(it.rect[1] / CARD_H * 100).toFixed(2)}%;width:${(it.rect[2] / CARD_W * 100).toFixed(2)}%;height:${(it.rect[3] / CARD_H * 100).toFixed(2)}%`;
      host.appendChild(b);
    }
  }
}
function paintDetails(frontC: HTMLCanvasElement, backC: HTMLCanvasElement, s: Sides) {
  for (const [id, src, on] of [['mFront', frontC, s.front], ['mBack', backC, s.back]] as const) {
    if (!on) continue; const cv = $(id).querySelector('canvas') as HTMLCanvasElement; const x = cv.getContext('2d'); if (x) { x.clearRect(0, 0, cv.width, cv.height); x.drawImage(src, 0, 0, cv.width, cv.height); }
  }
}

const hasWebGL2 = () => { try { const x = document.createElement('canvas').getContext('webgl2'); if (!x) return false; x.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch { return false; } };

// The 3D engine (lanyard tour -> finale) is created lazily; the hero never touches it.
interface Gfx { g: GL; world: World; story: Story; tFront: WebGLTexture; tBack: WebGLTexture }
type GlState = 'idle' | 'booting' | 'ready' | 'lost' | 'failed';

async function boot() {
  wireStatic();
  const root = document.documentElement;
  setProgress(0.05);
  let sm = scrollY;                                   // smoothed scroll position
  const sections: Inputs['sections'] = {};
  let docH = 1;
  const measure = () => { for (const id of SECTION_IDS) { const el = document.getElementById(id); if (!el) continue; const r = el.getBoundingClientRect(); sections[id] = { top: r.top + scrollY, h: r.height }; } docH = document.documentElement.scrollHeight; };
  const hud = new Hud();
  root.classList.toggle('reduced', reducedMQ.matches);

  // ---- scroll progress (a transform on one fixed element: no layout work)
  const pfill = document.getElementById('pbarFill') as HTMLElement | null; let lastPb = -1;
  const setPb = (y: number) => { const v = clamp(y / Math.max(1, docH - innerHeight)); if (pfill && Math.abs(v - lastPb) > 0.0005) { lastPb = v; pfill.style.transform = `scaleX(${v.toFixed(4)})`; } };

  // ---- hero image sequence (starts first: it is the only thing the first screen needs)
  let vw = innerWidth, vh = innerHeight;
  let seqState: SeqState = 'idle';
  const onSeq = (s: SeqState) => { seqState = s; root.classList.toggle('seq-ready', s === 'ready'); root.classList.toggle('seq-fail', s === 'failed'); finishLoader(); };
  const seq = new FrameSequence({ canvas: $<HTMLCanvasElement>('seqc'), host: $('reveal'), onState: onSeq, lowEnd });
  let seqStarted = false;
  const startSeq = () => { if (seqStarted || reducedMQ.matches) return; seqStarted = true; seq.start(pickSet(vw, vh, devicePixelRatio || 1, lowEnd)); };
  measure();
  const heroBar = new HeroBar(reducedMQ, () => goTo('reveal'));

  // ---- loader: gone once the first frame is on screen (or the static fallback has taken over)
  let loaderDone = false, loaderTimer = 0, glState: GlState = 'idle', gfx: Gfx | null = null, glOn = false, glEpoch = 0, lostTimer = 0, fallbackOn = false;
  const finishLoader = () => {
    if (loaderDone) return;
    const heroOk = !inGL() && (reducedMQ.matches || seqState === 'ready' || seqState === 'failed');
    if (!heroOk && !(inGL() && glState === 'ready')) return;
    loaderDone = true; $('loader').classList.add('done'); root.classList.add('ready');
  };
  const inGL = () => !!sections.lanyard && sm >= sections.lanyard.top;
  startSeq();

  // ---- 2D card art (details sheet + editor + 3D textures all draw from these canvases)
  await loadFonts(); setProgress(0.3);
  const im = await loadCardImages(); setProgress(0.5);
  if (im.failed.length) toast('Some card artwork could not be loaded (' + im.failed.join(', ') + '). The card is shown without it.');
  const scale = mobile ? 1.25 : 2;
  const F = makeCanvas(scale), B = makeCanvas(scale);
  drawFront(F.x, im, DEFAULT_CARD); drawBack(B.x, im, DEFAULT_CARD);
  buildDetailBoxes(); paintDetails(F.c, B.c, { front: true, back: true });

  // flat 2D preview used when WebGL is unavailable (it mirrors the same canvases the editor draws)
  const fbF = $<HTMLCanvasElement>('fbFront'), fbB = $<HTMLCanvasElement>('fbBack');
  const paintFlat = (s: Sides) => { if (!fallbackOn) return; for (const [c, src, on] of [[fbF, F.c, s.front], [fbB, B.c, s.back]] as const) if (on) { const x = c.getContext('2d'); if (x) { x.clearRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height); } } };
  const ed = new Editor(im, F.x, B.x, sides => {
    if (gfx && glState === 'ready') { try { if (sides.front) gfx.g.updateTex(gfx.tFront, F.c); if (sides.back) gfx.g.updateTex(gfx.tBack, B.c); } catch (e) { console.warn('texture update failed', e); } }
    paintDetails(F.c, B.c, sides); paintFlat(sides);
  });
  setProgress(0.8);
  // ---- hero V2 intro layers: the seal pieces, the ID shape; the card face is drawn here without its seal (the seal flies in on top)
  let intro: HeroIntro | null = null;
  if (!reducedMQ.matches) try {
    const blank = document.createElement('canvas'); blank.width = blank.height = 2;
    const fc = makeCanvas(mobile ? 0.6 : 0.8); drawFront(fc.x, { ...im, seal: blank as unknown as HTMLImageElement }, DEFAULT_CARD);
    const lab = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('seal parts')); i.src = A.cardSealParts; });
    intro = new HeroIntro($('seq'), { seal: im.seal, labels: lab, face: fc.c, faceW: fc.c.width, faceH: fc.c.height, lowEnd, maskUrl: A.cardSeal });
  } catch (e) { console.warn('hero intro unavailable', e); }
  const layoutIntro = () => { if (!intro) return; const m = MANIFEST.sets[seq.setId]; intro.layout(seq.setId, m.w, m.h); };
  layoutIntro();
  (window as any).__isu = { sections, hud, seq, last: null, gfx: null, editor: ed, state: () => ({ gl: glState, fallback: fallbackOn }) };   // also read by tools/test_hero.py

  /** No 3D: show the flat page, and move the editor next to the cards so the ID can still be customised. */
  const enterFallback = (why: string) => {
    if (fallbackOn) return; fallbackOn = true; glEpoch++; clearTimeout(lostTimer); console.warn('flat fallback:', why);
    seq.destroy(); heroBar.stop(); root.classList.add('no-webgl'); root.classList.remove('gl-on');
    for (const c of [fbF, fbB]) { c.width = CARD_W; c.height = CARD_H; }
    for (const [id, key] of [['fbSeal', 'lan_seal'], ['fbWord', 'lan_wordmark'], ['fbFlame', 'lan_flame']] as const) (document.getElementById(id) as HTMLImageElement).src = A[key];
    $('fbEditor').appendChild($('editor')); ed.setCollapsed(false);
    paintFlat({ front: true, back: true });
    $('fallback').hidden = false; $('loader').classList.add('done'); root.classList.add('ready'); scrollTo(0, 0); setPb(0);
    addEventListener('scroll', () => setPb(scrollY), { passive: true });
  };
  if (!hasWebGL2()) { enterFallback('WebGL 2 unavailable'); return; }

  // ---- 3D engine, created on demand
  const canvas = $<HTMLCanvasElement>('gl');
  let quality = TEST ? 1 : (mobile ? 0.8 : 1), cw = 0, ch = 0, dpr = Math.min(devicePixelRatio || 1, lowEnd ? 1.5 : 2);
  const resizeGL = () => {
    dpr = Math.min(devicePixelRatio || 1, lowEnd ? 1.5 : 2);     // low-end GPUs never fill a 2x canvas
    const w = Math.max(2, Math.round(vw * dpr * quality)), h = Math.max(2, Math.round(vh * dpr * quality));
    if (w !== cw || h !== ch) { cw = w; ch = h; canvas.width = w; canvas.height = h; }
  };
  // Context loss is recoverable: keep the page, show the last hero frame, rebuild the GPU resources when the browser restores the context.
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); if (fallbackOn) return;
    glEpoch++; glState = 'lost'; gfx = null; (window as any).__isu.gfx = null; setGL(false);
    toast('The graphics driver was interrupted. Restoring the 3D view…', 8000);
    clearTimeout(lostTimer); lostTimer = window.setTimeout(() => { if (glState === 'lost') { toast('The 3D view could not be restored, so the flat version is shown.'); enterFallback('context not restored'); } }, 8000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (glState !== 'lost') return; clearTimeout(lostTimer); glState = 'idle'; toast('3D view restored.', 2500); wake();   // run() boots a fresh engine on the next frame
  });
  const bootGL = async () => {
    if (glState !== 'idle') return; glState = 'booting'; const my = ++glEpoch, stale = () => my !== glEpoch;
    try {
      resizeGL();
      const g = new GL(canvas);
      const tFront = g.tex(F.c), tBack = g.tex(B.c); await idle(); if (stale()) return;
      const names = ['base', 'values', 'flame', 'ornament', 'seal', 'wordmark', 'clip'] as const;
      const imgs = await Promise.all(names.map(n => loadImg(A['lan_' + n]))); if (stale()) return;
      const T: Record<string, WebGLTexture> = {};
      for (let k = 0; k < names.length; k++) { T[names[k]] = g.tex(imgs[k], { maxSize: mobile ? 2048 : 4096 }); await idle(); if (stale()) return; }   // one texture per task keeps the page responsive
      const tex: Textures = { front: tFront, back: tBack, base: T.base, vals: T.values, flame: T.flame, orn: T.ornament, seal: T.seal, word: T.wordmark, clip: T.clip };
      const world = new World(g, mobile); await idle(); if (stale()) return;
      world.setTextures(tex);
      hud.world = world; gfx = { g, world, story: new Story(), tFront, tBack };
      glState = 'ready'; (window as any).__isu.gfx = gfx;
      finishLoader(); wake();
    } catch (e) { if (stale()) return; console.error(e); glState = 'failed'; toast('The 3D view could not start on this device, so the flat version is shown.'); enterFallback('3D boot failed'); }
  };

  // ---- layout / input
  const onResize = () => { vw = innerWidth; vh = innerHeight; measure(); if (seqStarted) seq.resize(vw, vh, devicePixelRatio || 1); layoutIntro(); if (glState === 'ready') resizeGL(); wake(); };
  addEventListener('resize', onResize); addEventListener('orientationchange', () => setTimeout(onResize, 200));
  new ResizeObserver(() => { measure(); wake(); }).observe(document.body);
  document.fonts.ready.then(() => { measure(); wake(); });
  reducedMQ.addEventListener?.('change', () => { root.classList.toggle('reduced', reducedMQ.matches); if (reducedMQ.matches) heroBar.stop(); startSeq(); setTimeout(onResize, 50); });
  let mt: [number, number] = [0, 0], ms: [number, number] = [0, 0];
  addEventListener('pointermove', e => { if (!glOn) return; mt = [(e.clientX / vw) * 2 - 1, -((e.clientY / vh) * 2 - 1)]; wake(); }, { passive: true });
  document.addEventListener('pointerleave', () => { mt = [0, 0]; });
  addEventListener('scroll', () => wake(), { passive: true });

  // ---- loop: event-driven in the hero (one rAF per scroll change), continuous only while the 3D scenes are live
  let last = performance.now(), time = 0, slow = 0, fast = 0, raf = 0, heroP = -1, heroDk = -1;
  const wake = () => { if (!raf && !fallbackOn) raf = requestAnimationFrame(tick); };
  const setGL = (on: boolean) => { if (on !== glOn) { glOn = on; root.classList.toggle('gl-on', on); } };
  const run = (now: number, forced?: { sy: number; time: number }): boolean => {
    if (fallbackOn) return false;
    const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now;
    const reduced = reducedMQ.matches;
    const target = forced ? forced.sy : scrollY;
    sm = (reduced || TEST || forced) ? target : sm + (target - sm) * (1 - Math.exp(-dt * 12));
    if (Math.abs(target - sm) < 0.1) sm = target;
    const lan = sections.lanyard, rev = sections.reveal;
    if (!lan || !rev) return false;
    const p = clamp((sm - rev.top) / Math.max(1, rev.h));
    setPb(sm);
    // warm the 3D engine up as the toss finishes (or at once when the page opens further down)
    if (glState === 'idle' && (toOld(p) > 0.55 || sm >= lan.top - vh * 0.5)) void bootGL();

    if (sm < lan.top || glState !== 'ready') {
      // ------------------------------------------------ HERO: image sequence, no WebGL
      setGL(false);
      heroBar.update(sm < lan.top, p);
      // jumped past the hero before the 3D engine is ready: bring the loader back if it takes a while
      if (loaderDone && inGL() && glState !== 'ready' && !loaderTimer) loaderTimer = window.setTimeout(() => { loaderTimer = 0; if (inGL() && glState !== 'ready') { loaderDone = false; $('loader').classList.remove('done'); } }, 700);
      const hp = reduced ? (p < 0.4 ? 0 : 1) : p < HERO_S1 ? 0 : toOld(p) < 0.045 ? 0.045 * Math.min(1, (p - HERO_S1) / (HERO_HAND - HERO_S1)) : toOld(p);   // reduced motion: title, then the finished presentation; V2: the title stays through the seal assembly
      if (!reduced) { seq.setProgress(p); intro?.update(p, seq.currentLoaded); }
      const dk = reduced || !intro ? 0 : darkness(p);
      if (hp !== heroP || dk !== heroDk) { heroP = hp; heroDk = dk; hud.updateHero(hp, dk); document.documentElement.classList.toggle('introDark', dk > 0.5); }
      (window as any).__isu.last = (window as any).__isu.last || { frame: null, hud: null };
      return sm !== target;
    }
    // ------------------------------------------------ 3D scenes (lanyard tour -> finale)
    heroBar.update(false, 1);
    time = forced ? forced.time : time + dt;
    const { g, world, story } = gfx!;
    ms = [ms[0] + (mt[0] - ms[0]) * (1 - Math.exp(-dt * 5)), ms[1] + (mt[1] - ms[1]) * (1 - Math.exp(-dt * 5))];
    if (!TEST && !forced) {
      if (dt > 1 / 38) { slow++; fast = 0; } else if (dt < 1 / 56) { fast++; slow = 0; } else { slow = Math.max(0, slow - 1); }
      if (slow > 40 && quality > 0.55) { quality = Math.max(0.55, quality * 0.86); slow = 0; resizeGL(); }
      else if (fast > 300 && quality < (mobile ? 0.9 : 1)) { quality = Math.min(mobile ? 0.9 : 1, quality * 1.08); fast = 0; resizeGL(); }
    }
    const det = sections.details;
    const covered = !!det && target >= det.top - 1 && target + vh <= det.top + det.h + 1;
    hud.setSheetCover(covered);
    if (covered) return sm !== target;
    const { frame, hud: hs } = story.update({ sy: sm, vw, vh, time, mouse: ms, reduced, mobile, sections, path: world.path });
    frame.w = cw; frame.h = ch;
    world.render(frame);
    setGL(true); heroP = -1;
    hud.update(hs, frame, vw, vh, time, frame.mood);
    (window as any).__isu.last = { frame, hud: hs };
    void g;
    return true;
  };
  let frameErrs = 0;
  const tick = (now: number) => { raf = 0; try { if (run(now) && !TEST) wake(); } catch (e) { if (frameErrs++ < 3) console.error('frame error', e); if (!TEST) wake(); } };   // one bad frame must not stop the loop
  Object.assign((window as any).__isu, { run: (sy: number, t = 1) => run(performance.now(), { sy, time: t }), size: () => [cw, ch], quality: (q: number) => { quality = q; resizeGL(); } });

  await nextFrame(); run(performance.now());
  setProgress(1);
  // never hold the page hostage: the first frame has 9 s (see FrameSequence), then the static image takes over
  const poll = () => { finishLoader(); if (!loaderDone) setTimeout(poll, 400); }; poll();
}

boot().catch(err => {
  console.error(err);
  document.getElementById('loader')?.classList.add('done'); document.documentElement.classList.add('seq-fail');
  toast('Something went wrong while starting the page. Showing the static view; reloading may help.', 12000);
});
