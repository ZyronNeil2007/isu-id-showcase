// Hero V2 intro: the ISU seal is engineered piece by piece in a dark assembly space, the lights come up on the Creation of Adam,
// and the seal becomes the student ID. Everything here is a pure function of the hero's scroll progress P (0..1): scrolling back replays it in reverse.
//
//   Scene 1  Mechanical assembly (dark stage, camera starts in a macro close-up and pulls back)
//     0.000 - 0.030  01 Awakening           a narrow beam, the alignment crosshair and dial are drawn
//     0.025 - 0.135  02 Foundation          Base ring turns in, the Weave Rope closes segment by segment, the Circle Rays arrive in four paired stages
//     0.110 - 0.215  03 Central identity    Book, Coat of Arms, Landscapes, Leaf, Gear and the Technology Element each take their own path into place
//     0.200 - 0.260  04 Torch and Flame     torch body slides home, then the flame ignites from its base; the centre is lit
//     0.248 - 0.290  05 Laurel              both sprigs close in around the ring in three mirrored sections
//     0.282 - 0.325  06 Final lock          registration settles, the dial and markings retire, a light sweep crosses the finished seal; it is held still
//   0.315 - 0.36   the lights come up and the seal glides to the spot between the hands
//   Scene 2  Creation of Adam      baked frames: two hands come in and point at the seal (card absent); the seal floats, a halo breathes
//   Scene 3  Transformation        hands withdraw; the seal turns into the ID (circle -> card shape, iris reveal of the card face, tilt -> flat, the seal flies into its slot)
//   HAND -   the 3D card in the frame sequence takes over (same place, same size) and the original flip / catch / toss runs unchanged
//
// The artwork is never redrawn or distorted: the pieces are the pixels of assets/raw/seal.png, partitioned by a label map (tools/seal_segment.py);
// they move, turn and slide, and at rest they recompose to the original exactly.
import type { SetId } from './manifest.generated';

/** where the baked intro frames start: the hands enter at the end of the assembly. Frames were baked on their own scale (b), see tools/encode_intro.py */
export const S1 = 0.33, SPEED = 0.7;
export const sb = (b: number) => S1 + (b - 0.15) * SPEED;
export const HAND = sb(0.37);                                   // progress where the frame sequence's 3D card takes over
/** progress of the old story (hover -> flip -> catch -> toss -> lanyard) that belongs to hero progress P */
export const toOld = (P: number) => (P < HAND ? 0 : Math.min(1, 0.07 + ((P - HAND) * 0.93) / (1 - HAND)));
/** 1 = the dark assembly space, 0 = the lights are up (drives the HUD tone and the title) */
export const darkness = (P: number) => 1 - ease(range(P, 0.315, 0.36));

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const range = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function ease(t: number) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
// motion profiles: each class of part moves differently
const inOutQuart = (t: number) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);     // heavy structural parts: long slow start, long soft stop
const outQuart = (t: number) => 1 - Math.pow(1 - t, 4);                                                // small parts: quick, precise, decisive stop
const outQuint = (t: number) => 1 - Math.pow(1 - t, 5);
const inOutSine = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;
/** a very small damped rock after arrival (registration): 0 at both ends */
const kickK = (u: number) => Math.sin(u * Math.PI * 2.5) * Math.pow(1 - u, 2);

/** where the seal and the card sit in the baked frames (fractions of the frame; measured from the baked intro frames, see HERO.md) */
const ANCHOR = {
  land: { cx: 0.497, cy: 0.715, d: 0.27, card: [0.4356, 0.5422, 0.5583, 0.9256] },     // d: seal diameter as a fraction of the frame height
  port: { cx: 0.4925, cy: 0.6, d: 0.1154, card: [0.36, 0.5192, 0.625, 0.7123] },
};
const CARD = { w: 816, h: 1296, seal: [34, 78, 137, 137] };       // card art space (src/art/cardArt.ts)
const SS = 512, C0 = 255.5;

// ----------------------------------------------------------------------------------------------------------- the parts of the seal
// label ids in assets/raw/seal_parts.png -> the documented components (isu-visual-identity, "Anatomy of the seal")
//  1 Weave Rope   2 Base (the lettered ring)   3 Circle Rays   4 Flame + 13 Torch (Torch and Flame)   5 Book   9 Coat of Arms   10 Landscapes   11 Leaf
//  6 Gear   12 Technology Element   7/8 Laurel (left / right)
interface Pose { x: number; y: number; r: number; s: number; o: number; clip: number; }     // offsets in seal units (512 = the seal's width), degrees, scale, opacity, clip (fraction hidden from the top)
interface Spec {
  key: string; id: number; z: number; a: number; b: number;
  where?: (x: number, y: number) => boolean;           // a sub-region of the label (sectors, halves)
  pose: (t: number) => Partial<Pose>;                  // t = 0..1 inside [a, b]
  about: 'seal' | 'self'; kick?: [number, number, number];     // registration rock after arrival: axis x, y, amplitude (seal units)
  group?: 'rope' | 'rays';
}
const turn = (x: number, y: number) => { const a = Math.atan2(x - C0, -(y - C0)); return (a < 0 ? a + Math.PI * 2 : a) / (Math.PI * 2); };     // 0..1 clockwise from the top
const sector = (n: number, i: number) => (x: number, y: number) => { const t = turn(x, y) * n; return t >= i && t < i + 1; };
const SPECS: Spec[] = [];
// 02 Base: heavy, turns in with inertia
SPECS.push({ key: 'base', id: 2, z: 1, a: 0.025, b: 0.08, about: 'seal', pose: t => ({ r: -34 * (1 - inOutQuart(t)), s: lerp(0.965, 1, inOutQuart(t)), o: clamp(t * 3) }) });
// 02 Weave Rope: a continuous structure that closes clockwise, 16 segments each seating radially while the whole ring turns
const NR = 16;
for (let i = 0; i < NR; i++) {
  const a = 0.05 + (i / NR) * 0.045, mid = ((i + 0.5) / NR) * Math.PI * 2, dx = Math.sin(mid), dy = -Math.cos(mid);
  SPECS.push({ key: 'rope' + i, id: 1, z: 0, a, b: a + 0.036, about: 'seal', group: 'rope', where: sector(NR, i), pose: t => { const e = 1 - outQuart(t); return { x: dx * 26 * e, y: dy * 26 * e, o: clamp(t * 4) }; } });
}
// 03 Circle Rays: four paired stages (opposite sectors together), each pair slides in along its own ray while turning a few degrees
const NY = 8, STAGE = [0, 4, 2, 6, 1, 5, 3, 7];
for (let k = 0; k < NY; k++) {
  const i = STAGE[k], st = k >> 1, a = 0.088 + st * 0.012, mid = ((i + 0.5) / NY) * Math.PI * 2, dx = Math.sin(mid), dy = -Math.cos(mid), sgn = i % 2 ? -1 : 1;
  SPECS.push({ key: 'ray' + i, id: 3, z: 2, a, b: a + 0.04, about: 'seal', where: sector(NY, i), pose: t => { const e = 1 - inOutQuart(t); return { x: dx * 64 * e, y: dy * 64 * e, r: sgn * 9 * e, o: clamp(t * 3) }; } });
}
// 03 Book: the largest piece in the centre, rises from below, heavy and level
SPECS.push({ key: 'book', id: 5, z: 3, a: 0.11, b: 0.15, about: 'self', kick: [0, 1, 1.1], pose: t => { const e = 1 - inOutQuart(t); return { y: 120 * e, r: -2.5 * e, s: 1 + 0.05 * e, o: clamp(t * 3) }; } });
// 03 Landscapes: slide up into the shield's lower field
SPECS.push({ key: 'land', id: 10, z: 4, a: 0.146, b: 0.182, about: 'self', kick: [0, 1, 0.7], pose: t => ({ y: 74 * (1 - outQuart(t)), o: clamp(t * 4) }) });
// 03 Coat of Arms: slides down from above with a controlled stop
SPECS.push({ key: 'coat', id: 9, z: 5, a: 0.128, b: 0.168, about: 'self', kick: [0, 1, 0.9], pose: t => ({ y: -108 * (1 - inOutQuart(t)), o: clamp(t * 3) }) });
// 03 Leaf: emerges from the soil line upwards (a reveal, no scaling of the artwork)
SPECS.push({ key: 'leaf', id: 11, z: 6, a: 0.176, b: 0.206, about: 'self', pose: t => ({ clip: 1 - outQuint(t), o: 1 }) });
// 03 Gear: turns 135 degrees into mesh (8 teeth: the end pose is identical), slight backlash on seating
SPECS.push({ key: 'gear', id: 6, z: 7, a: 0.158, b: 0.208, about: 'self', pose: t => ({ r: 135 * (1 - inOutQuart(t)) - 1.3 * Math.sin(Math.PI * range(t, 0.84, 1)), y: 60 * (1 - outQuart(t)), o: clamp(t * 3.5) }) });
// 03 Technology Element: the two node pairs slide in from the sides
SPECS.push({ key: 'techL', id: 12, z: 8, a: 0.19, b: 0.222, about: 'self', kick: [1, 0, 0.6], where: x => x < C0, pose: t => ({ x: -88 * (1 - outQuart(t)), o: clamp(t * 4) }) });
SPECS.push({ key: 'techR', id: 12, z: 8, a: 0.19, b: 0.222, about: 'self', kick: [-1, 0, 0.6], where: x => x >= C0, pose: t => ({ x: 88 * (1 - outQuart(t)), o: clamp(t * 4) }) });
// 04 Torch and Flame: the torch body slides down into the book's crease, then the flame ignites from its base
SPECS.push({ key: 'torch', id: 13, z: 9, a: 0.2, b: 0.234, about: 'self', kick: [0, 1, 0.8], pose: t => ({ y: -132 * (1 - inOutQuart(t)), o: clamp(t * 3) }) });
SPECS.push({ key: 'flame', id: 4, z: 10, a: 0.228, b: 0.262, about: 'self', pose: t => ({ clip: 1 - outQuart(t), o: 1 }) });
// 05 Laurel: mirrored, three sections each (bottom to top along the sprig), swinging along the ring about the seal's centre
const YR: Record<number, [number, number]> = {};                 // vertical extent of each laurel's pixels, filled when the seal is cut
for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
  const a = 0.25 + k * 0.012, id = side < 0 ? 7 : 8;
  SPECS.push({ key: `lau${side < 0 ? 'L' : 'R'}${k}`, id, z: 11, a, b: a + 0.026, about: 'seal',
    where: (_x, y) => { const r = YR[id]; return !!r && Math.min(2, Math.floor(((y - r[0]) / (r[1] - r[0] + 1)) * 3)) === 2 - k; },
    pose: t => { const e = 1 - inOutQuart(t); return { r: side * 30 * e, o: clamp(t * 3) }; } });
}

interface Piece { el: HTMLCanvasElement; s: Spec; last: string; }
export interface IntroOpts { seal: HTMLImageElement; labels: HTMLImageElement; face: CanvasImageSource; faceW: number; faceH: number; lowEnd: boolean; maskUrl: string; }
const NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => { const e = document.createElement(tag); e.className = cls; return e; };

export class HeroIntro {
  private root = el('div', ''); private veil = el('i', 'iVeil'); private far = el('div', 'iFar'); private beam = el('i', 'iBeam'); private pool = el('i', 'iPool');
  private cam = el('div', 'iCam'); private rig = el('div', 'iRig'); private ropeG = el('div', 'iGrp'); private glint = el('i', 'iGlint'); private flameLight = el('i', 'iFlame'); private vig = el('i', 'iVig');
  private tech!: SVGSVGElement; private dial!: SVGGElement; private pointer!: SVGPathElement; private drawn: { e: SVGElement; a: number; b: number }[] = [];
  private glow = el('i', 'iGlow'); private shade = el('i', 'iShade');
  private group = el('div', 'iGroup'); private under = el('i', 'iUnder'); private plate = el('i', 'iPlate'); private faceC = document.createElement('canvas');
  private motes: HTMLElement[] = []; private pieces: Piece[] = []; private groups: Record<string, HTMLElement> = {};
  private g = { vw: 0, vh: 0, set: 'lg' as SetId, cx1: 0, cy1: 0, d1: 0, ax: 0, ay: 0, ad: 0, cl: 0, ct: 0, cw: 0, ch: 0, ccx: 0, ccy: 0, sx: 0, sy: 0, sd: 0, ux: 0, uy: 0, uw: 0, uh: 0 };
  private key = ''; private shown = true; private built = false; private camLast = '';
  constructor(private host: HTMLElement, private o: IntroOpts) { this.build(); }

  get active() { return this.shown; }

  private build() {
    const o = this.o, r = this.root; r.id = 'intro'; r.setAttribute('aria-hidden', 'true'); this.faceC.className = 'iFace';
    // ---- cut the seal into its parts (a pixel partition: every opaque pixel belongs to exactly one part)
    const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const sc = mk(SS, SS), lc = mk(SS, SS), sx = sc.getContext('2d', { willReadFrequently: true })!, lx = lc.getContext('2d', { willReadFrequently: true })!;
    sx.drawImage(o.seal, 0, 0, SS, SS); lx.drawImage(o.labels, 0, 0, SS, SS);
    const S = sx.getImageData(0, 0, SS, SS).data, Lb = lx.getImageData(0, 0, SS, SS).data;
    this.groups.rope = this.ropeG; this.ropeG.className = 'iGrp';
    this.rig.append(this.ropeG);
    for (const id of [7, 8]) { let a = SS, b = 0; for (let y = 0; y < SS; y++) for (let x = 0; x < SS; x++) if (Lb[(y * SS + x) * 4] === id) { if (y < a) a = y; if (y > b) b = y; } YR[id] = [a, b]; }
    const sorted = [...SPECS].sort((a, b) => a.z - b.z);
    for (const s of sorted) {
      const inS = (x: number, y: number) => Lb[(y * SS + x) * 4] === s.id && (!s.where || s.where(x, y));
      let x0 = SS, y0 = SS, x1 = -1, y1 = -1;
      for (let y = 0; y < SS; y++) for (let x = 0; x < SS; x++) if (inS(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) continue;
      const w = x1 - x0 + 1, h = y1 - y0 + 1, c = mk(w, h), cx = c.getContext('2d')!, im = cx.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inS(x + x0, y + y0)) { const i = ((y + y0) * SS + x + x0) * 4, j = (y * w + x) * 4; im.data[j] = S[i]; im.data[j + 1] = S[i + 1]; im.data[j + 2] = S[i + 2]; im.data[j + 3] = S[i + 3]; }
      cx.putImageData(im, 0, 0);
      c.className = 'iPiece'; const oxy = s.about === 'seal' ? [C0 + 0.5 - x0, C0 + 0.5 - y0] : [w / 2, h / 2];
      c.style.cssText = `left:${x0}px;top:${y0}px;width:${w}px;height:${h}px;transform-origin:${oxy[0]}px ${oxy[1]}px`;
      (s.group === 'rope' ? this.ropeG : this.rig).appendChild(c); this.pieces.push({ el: c, s, last: '' });
    }
    // light that belongs to the centre, and the registration markings (environment, not part of the seal)
    this.flameLight.style.cssText = 'left:167px;top:60px;width:180px;height:200px'; this.vig.className = 'iVig';
    this.glint.className = 'iGlint'; this.glint.style.cssText = `-webkit-mask-image:url(${o.maskUrl});mask-image:url(${o.maskUrl})`;
    this.rig.append(this.vig, this.flameLight, this.glint);
    this.buildTech();
    this.rig.prepend(this.tech);
    // ---- the ID (card shape, then its face), tilted as one group
    this.group.className = 'iGroup'; this.under.className = 'iUnder'; this.plate.className = 'iPlate';
    this.faceC.width = o.faceW; this.faceC.height = o.faceH; this.faceC.getContext('2d')!.drawImage(o.face, 0, 0, o.faceW, o.faceH);
    this.group.append(this.under, this.plate, this.faceC);
    // ---- atmosphere
    const n = o.lowEnd ? 7 : 16;
    for (let i = 0; i < n; i++) this.motes.push(el('i', 'iMote'));
    this.far.append(this.beam, this.pool); this.cam.append(this.rig);
    r.append(this.veil, this.far, this.glow, this.group, this.shade, this.cam, ...this.motes);
    this.host.appendChild(r); this.built = true;
  }

  /** the alignment crosshair, a dial with ticks and a registration pointer: thin gold line work, drawn by scroll, retired before the seal is shown */
  private buildTech() {
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '-192 -192 896 896'); svg.setAttribute('class', 'iTech'); this.tech = svg;
    const add = (tag: string, attrs: Record<string, string>, a: number, b: number, parent: Element = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.setAttribute('pathLength', '1'); parent.appendChild(e); this.drawn.push({ e: e as SVGElement, a, b }); return e; };
    const c = 256;
    add('path', { d: `M${c} -150 V${c - 292} M${c} ${c + 292} V662 M-150 ${c} H${c - 292} M${c + 292} ${c} H662`, class: 'ln' }, 0.0, 0.028);          // the centre lines, drawn outwards
    add('circle', { cx: String(c), cy: String(c), r: '270', class: 'ln' }, 0.006, 0.05);
    add('circle', { cx: String(c), cy: String(c), r: '292', class: 'ln thin' }, 0.014, 0.056);
    const g = document.createElementNS(NS, 'g'); svg.appendChild(g); this.dial = g;
    for (let i = 0; i < 72; i++) { const a = (i * 5 * Math.PI) / 180, long = i % 6 === 0, r0 = 292, r1 = r0 + (long ? 16 : 7); add('path', { d: `M${c + Math.sin(a) * r0} ${c - Math.cos(a) * r0} L${c + Math.sin(a) * r1} ${c - Math.cos(a) * r1}`, class: long ? 'ln' : 'ln thin' }, 0.012 + (i / 72) * 0.03, 0.024 + (i / 72) * 0.03, g); }
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add('path', { d: `M${c + sx * 330} ${c + sy * 306} h${-sx * 26} M${c + sx * 330} ${c + sy * 306} v${-sy * 26}`, class: 'ln' }, 0.02, 0.05);   // registration brackets
    this.pointer = add('path', { d: `M${c} ${c - 270} l-6 -14 h12 z`, class: 'fill' }, 0.02, 0.04) as SVGPathElement;
  }

  /** viewport / frame-set changed: recompute where everything sits */
  layout(set: SetId, iw: number, ih: number) {
    const vw = innerWidth, vh = innerHeight, g = this.g, k = Math.max(vw / iw, vh / ih);
    const hw = this.host.clientWidth || vw, hh = this.host.clientHeight || vh, fx = hw / vw, fy = hh / vh;     // the frame canvas is stretched to the host box
    const A = set === 'pt' ? ANCHOR.port : ANCHOR.land, X = (f: number) => (vw / 2 + (f - 0.5) * iw * k) * fx, Y = (f: number) => (vh / 2 + (f - 0.5) * ih * k) * fy;
    g.vw = hw; g.vh = hh; g.set = set;
    const port = set === 'pt';
    g.d1 = port ? Math.min(hw * 0.8, hh * 0.42) : Math.min(hh * 0.58, hw * 0.7, 560); g.cx1 = hw / 2; g.cy1 = hh * (port ? 0.57 : 0.55);
    g.ax = X(A.cx); g.ay = Y(A.cy); g.ad = A.d * ih * k * fy;
    g.cl = X(A.card[0]); g.ct = Y(A.card[1]); g.cw = X(A.card[2]) - g.cl; g.ch = Y(A.card[3]) - g.ct; g.ccx = g.cl + g.cw / 2; g.ccy = g.ct + g.ch / 2;
    const sl = CARD.seal; g.sx = g.cl + ((sl[0] + sl[2] / 2) / CARD.w) * g.cw; g.sy = g.ct + ((sl[1] + sl[3] / 2) / CARD.h) * g.ch; g.sd = (sl[2] / CARD.w) * g.cw;
    // box that holds both the seal's circle and the card (the clip-path shape is defined inside it)
    const x0 = Math.min(g.cl, g.ax - g.ad / 2) - 4, y0 = Math.min(g.ct, g.ay - g.ad / 2) - 4, x1 = Math.max(g.cl + g.cw, g.ax + g.ad / 2) + 4, y1 = Math.max(g.ct + g.ch, g.ay + g.ad / 2) + 4;
    g.ux = x0; g.uy = y0; g.uw = x1 - x0; g.uh = y1 - y0;
    const gs = this.group.style; gs.left = '0'; gs.top = '0'; gs.width = hw + 'px'; gs.height = hh + 'px';
    const f = this.faceC.style; f.left = g.cl + 'px'; f.top = g.ct + 'px'; f.width = g.cw + 'px'; f.height = g.ch + 'px';
    const u = this.under.style; u.left = g.cl + 'px'; u.top = g.ct + 'px'; u.width = g.cw + 'px'; u.height = g.ch + 'px'; u.borderRadius = g.cw * 0.045 + 'px';
    const p = this.plate.style; p.left = g.ux + 'px'; p.top = g.uy + 'px'; p.width = g.uw + 'px'; p.height = g.uh + 'px';
    // the assembly space: the beam and the pool of light sit on the seal's stage
    const bs = this.beam.style; bs.left = g.cx1 - hw * 0.5 + 'px'; bs.top = '-10%'; bs.width = hw + 'px'; bs.height = hh * 1.3 + 'px';
    const ps = this.pool.style, pd = g.d1 * 2.2; ps.width = ps.height = pd + 'px'; ps.left = g.cx1 - pd / 2 + 'px'; ps.top = g.cy1 - pd / 2 + 'px';
    this.key = '';       // force a repaint
  }

  update(P: number, handoffReady: boolean) {
    if (!this.built) return;
    const g = this.g; if (!g.vw) return;
    const on = P < HAND + 0.012;
    if (on !== this.shown) { this.shown = on; this.root.style.display = on ? '' : 'none'; if (!on) this.key = ''; }
    if (!on) return;
    const fade = handoffReady ? 1 - range(P, HAND - 0.003, HAND + 0.003) : 1;
    const key = P + '|' + fade; if (key === this.key) return; this.key = key;
    this.root.style.opacity = fade < 1 ? fade.toFixed(3) : '';
    const dk = darkness(P);

    // ======================================================== scene 1: the parts
    const gro = range(P, 0.05, 0.13);
    this.ropeG.style.transform = gro >= 1 ? '' : `rotate(${(-22 * (1 - inOutQuart(gro))).toFixed(2)}deg)`;                       // the rope ring turns while it closes
    for (const pc of this.pieces) {
      const s = pc.s, t = range(P, s.a, s.b);
      let v: string, op = '1', clip = '';
      if (t <= 0) { v = 'x'; op = '0'; }
      else {
        const q = s.pose(t), u = range(P, s.b, s.b + 0.022), kk = t >= 1 && s.kick && u < 1 ? s.kick[2] * kickK(u) : 0;
        const x = (q.x ?? 0) + (s.kick ? s.kick[0] * kk : 0), y = (q.y ?? 0) + (s.kick ? s.kick[1] * kk : 0), r = q.r ?? 0, sc = q.s ?? 1, o = q.o ?? 1;
        const still = x === 0 && y === 0 && r === 0 && sc === 1;
        v = still ? '' : `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
        op = o >= 1 ? '1' : o.toFixed(3); if (q.clip !== undefined && q.clip > 0) clip = `inset(${(q.clip * 100).toFixed(2)}% 0 0 0)`;
        v += clip ? '|' + clip : '';
      }
      if (v === pc.last) continue;
      pc.last = v; const [tr, cl] = v.split('|'); pc.el.style.opacity = op; pc.el.style.transform = tr === 'x' ? '' : tr || ''; pc.el.style.clipPath = cl || '';
    }
    // markings: drawn by scroll, retired before the seal is shown
    const mk = 1 - range(P, 0.285, 0.322);
    this.tech.style.opacity = mk.toFixed(3); this.tech.style.display = mk <= 0 ? 'none' : '';
    if (mk > 0) {
      for (const d of this.drawn) { const t = range(P, d.a, d.b); d.e.setAttribute('stroke-dasharray', '1'); d.e.setAttribute('stroke-dashoffset', (1 - t).toFixed(3)); if (d.e.getAttribute('class') === 'fill') (d.e as SVGElement).style.opacity = String(t); }
      this.pointer.setAttribute('transform', `rotate(${(range(P, 0.04, 0.285) * 360).toFixed(1)} 256 256)`);
    }
    // light: the beam narrows in, a pool of light under the seal grows with the construction, the centre is lit when the flame ignites
    const built = range(P, 0.03, 0.27), lit = Math.pow(Math.sin(Math.PI * range(P, 0.226, 0.29)), 1.5);
    this.beam.style.opacity = (dk * (0.25 + 0.75 * range(P, 0, 0.05)) * (1 - 0.4 * range(P, 0.26, 0.315))).toFixed(3);
    this.beam.style.transform = `scaleX(${lerp(0.06, 1, outQuart(range(P, 0, 0.06))).toFixed(3)}) skewX(-8deg)`;
    this.pool.style.opacity = (dk * (0.18 + 0.5 * built)).toFixed(3);
    this.flameLight.style.opacity = (lit * 0.95).toFixed(3); this.vig.style.opacity = (lit * 0.55).toFixed(3);
    this.veil.style.opacity = dk.toFixed(3);

    // ======================================================== the camera: macro close-up, push-ins on the key placements, pull back to the whole seal
    const u = g.d1 / SS, push = (a: number, b: number) => Math.pow(Math.sin(Math.PI * range(P, a, b)), 2);
    const zBase = lerp(1.55, 1.0, inOutSine(range(P, 0.0, 0.3)));
    const z = zBase * (1 + 0.05 * (push(0.11, 0.16) + push(0.128, 0.17) + push(0.2, 0.236) + push(0.228, 0.27)));
    const fxu = lerp(176, C0, inOutSine(range(P, 0.0, 0.29))), fyu = lerp(150, C0, inOutSine(range(P, 0.0, 0.29)));
    const camv = z === 1 && P > 0.3 ? '' : `translate(${g.cx1.toFixed(1)}px,${g.cy1.toFixed(1)}px) scale(${z.toFixed(4)}) translate(${(-(g.cx1 + (fxu - C0) * u)).toFixed(1)}px,${(-(g.cy1 + (fyu - C0) * u)).toFixed(1)}px)`;
    if (camv !== this.camLast) { this.camLast = camv; this.cam.style.transform = camv; }
    const fz = 1 + (z - 1) * 0.35; this.far.style.transform = P > 0.3 ? '' : `translate(${g.cx1.toFixed(1)}px,${g.cy1.toFixed(1)}px) scale(${fz.toFixed(4)}) translate(${(-(g.cx1 + (fxu - C0) * u * 0.5)).toFixed(1)}px,${(-(g.cy1 + (fyu - C0) * u * 0.5)).toFixed(1)}px)`;

    // ======================================================== where the seal is
    const glide = ease(range(P, 0.315, sb(0.17))), tc = range(P, sb(0.27), HAND);
    let cx = lerp(g.cx1, g.ax, glide), cy = lerp(g.cy1, g.ay, glide), d = lerp(g.d1, g.ad, glide);
    const lu = range(P, 0.282, 0.322), lockRot = lu > 0 && lu < 1 ? 1.1 * kickK(lu) : 0;                          // the final settle: rotational inertia of the ring dies out
    const floatK = range(P, sb(0.17), sb(0.2)) * (1 - range(P, sb(0.27), sb(0.3))), ph = P * 150;
    cy += Math.sin(ph) * g.ad * 0.012 * floatK; cx += Math.sin(ph * 0.7 + 1) * g.ad * 0.006 * floatK;
    // ======================================================== scene 3: the ID grows out of the seal
    const morph = ease(range(tc, 0.04, 0.5)), iris = ease(range(tc, 0.22, 0.86)), settle = ease(range(tc, 0.1, 0.92)), travel = ease(range(tc, 0.3, 0.84));
    const rx = 16 * (1 - settle), ry = -20 * (1 - settle), gsc = lerp(0.9, 1, settle);
    const gm = new DOMMatrix(); gm.translateSelf(g.ccx, g.ccy); const pm = new DOMMatrix(); pm.m34 = -1 / 1000; gm.multiplySelf(pm); gm.rotateSelf(rx, ry, 0); gm.scaleSelf(gsc); gm.translateSelf(-g.ccx, -g.ccy);
    const showId = tc > 0;
    this.group.style.display = showId ? '' : 'none';
    if (showId) {
      this.group.style.transform = gm.toString();
      const r0 = (g.ad * 0.96) / 2, L0 = g.ax - r0 - g.ux, T0 = g.ay - r0 - g.uy, R0 = g.uw - (L0 + 2 * r0), B0 = g.uh - (T0 + 2 * r0);
      const L1 = g.cl - g.ux, T1 = g.ct - g.uy, R1 = g.uw - (L1 + g.cw), B1 = g.uh - (T1 + g.ch), rc = g.cw * 0.045;
      this.plate.style.clipPath = `inset(${lerp(T0, T1, morph).toFixed(1)}px ${lerp(R0, R1, morph).toFixed(1)}px ${lerp(B0, B1, morph).toFixed(1)}px ${lerp(L0, L1, morph).toFixed(1)}px round ${lerp(r0, rc, morph).toFixed(1)}px)`;
      this.under.style.opacity = (range(tc, 0.3, 0.8) * 0.9).toFixed(3);
      const R = Math.hypot(g.cw, g.ch) * 1.05 * iris, edge = Math.max(8, g.cw * 0.14), f = this.faceC.style, sl = CARD.seal;
      const ix = ((sl[0] + sl[2] / 2) / CARD.w) * g.cw, iy = ((sl[1] + sl[3] / 2) / CARD.h) * g.ch;
      const m = iris <= 0 ? 'none' : `radial-gradient(circle at ${ix.toFixed(1)}px ${iy.toFixed(1)}px,#000 ${Math.max(0, R - edge).toFixed(1)}px,transparent ${R.toFixed(1)}px)`;
      f.webkitMaskImage = m; f.maskImage = m; f.visibility = iris <= 0 ? 'hidden' : 'visible';
    }
    // the seal: from the middle of the composition into its slot (follows the tilted card)
    let sx = cx, sy = cy, sd = d, tilt = 0;
    if (showId) {
      const q = gm.transformPoint(new DOMPoint(g.sx, g.sy, 0, 1)), qx = q.x / q.w, qy = q.y / q.w;
      sx = lerp(cx, qx, travel); sy = lerp(cy, qy, travel); sd = lerp(d, g.sd * gsc, travel);
      tilt = Math.sin(Math.PI * range(tc, 0, 0.5)) * 14;                                             // the seal turns a little as the card forms
    }
    const k = sd / SS;
    this.rig.style.transform = `translate(${(sx - SS / 2).toFixed(1)}px,${(sy - SS / 2).toFixed(1)}px) perspective(1400px) rotateY(${tilt.toFixed(2)}deg) rotate(${lockRot.toFixed(3)}deg) scale(${k.toFixed(4)})`;
    // a directional light sweep across the finished seal, masked to the seal's own shape
    const gl = range(P, 0.292, 0.328);
    this.glint.style.opacity = gl <= 0 || gl >= 1 ? '0' : (Math.sin(Math.PI * gl) * 0.6).toFixed(3);
    this.glint.style.backgroundPosition = `${lerp(-120, 220, inOutSine(gl)).toFixed(1)}% 0`;
    // ======================================================== atmosphere (scene 2 halo, shadow, motes)
    const halo = range(P, 0.33, sb(0.17)) * (1 - range(P, sb(0.3), HAND)), br = 0.8 + 0.2 * Math.sin(P * 95);
    const gs = this.glow.style, gd = d * 2.5; gs.width = gs.height = gd.toFixed(0) + 'px'; gs.transform = `translate(${(cx - gd / 2).toFixed(1)}px,${(cy - gd / 2).toFixed(1)}px)`; gs.opacity = (halo * br).toFixed(3);
    const sh = this.shade.style, sw = d * 0.8, sa = range(P, 0.3, 0.34) * (1 - range(P, sb(0.27), sb(0.34)));
    sh.width = sw.toFixed(0) + 'px'; sh.height = (sw * 0.16).toFixed(0) + 'px'; sh.transform = `translate(${(cx - sw / 2).toFixed(1)}px,${(cy + d * 0.58).toFixed(1)}px)`; sh.opacity = (sa * 0.5).toFixed(3);
    const ma = Math.max(range(P, 0.02, 0.1) * (1 - range(P, 0.3, 0.34)), range(P, 0.34, sb(0.17)) * (1 - range(P, sb(0.3), sb(0.36)))) * 0.9;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i], a = (i * 2.399) % (Math.PI * 2), rr = (0.55 + ((i * 0.37) % 0.9)) * g.d1 * 0.62, drift = (P * (0.5 + (i % 5) * 0.22) * 6 + i) % 1;
      const x = lerp(g.cx1, g.ax, glide) + Math.cos(a) * rr, y = lerp(g.cy1, g.ay, glide) + Math.sin(a) * rr * 0.7 - drift * g.d1 * 0.35 + g.d1 * 0.17;
      m.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; m.style.opacity = (ma * Math.sin(Math.PI * drift) * 0.7).toFixed(3);
    }
  }
}
