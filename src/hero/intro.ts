// Hero V2 intro: the ISU seal assembles, sits between two reaching hands, then becomes the student ID.
// Everything here is a pure function of the hero's scroll progress P (0..1), so scrolling back replays it exactly in reverse.
//
//   0.00 - 0.125  Scene 1  Assembly      the seal is cut into 8 pieces (see assets/raw/seal_parts.png); they arrive, turn and lock into place
//   0.125 - 0.17            the finished seal glides to the spot between the hands
//   0.15 - 0.27   Scene 2  Creation of Adam   baked frames: two hands come in and point at the seal (card absent); the seal floats, a halo breathes
//   0.27 - 0.37   Scene 3  Transformation     hands withdraw; the seal turns into the ID: circle -> card shape, iris reveal of the card face, tilt -> flat,
//                                             the seal travels into its slot on the card
//   0.37 -        the 3D card in the frame sequence takes over (same place, same size) and the original flip / catch / toss runs unchanged
//
// The artwork is never redrawn: the pieces are the pixels of assets/raw/seal.png, partitioned by a label map; at rest they recompose to the original exactly.
import type { SetId } from './manifest.generated';

export const HAND = 0.37;                                       // progress where the frame sequence's 3D card takes over
/** progress of the old story (hover -> flip -> catch -> toss -> lanyard) that belongs to hero progress P */
export const toOld = (P: number) => (P < HAND ? 0 : Math.min(1, 0.07 + ((P - HAND) * 0.93) / (1 - HAND)));

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const range = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const outBack = (t: number, s = 1.1) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);   // a small overshoot: the piece "clicks" into place

/** where the seal and the card sit in the baked frames (fractions of the frame; measured from the baked intro frames, see HERO.md) */
const ANCHOR = {
  land: { cx: 0.497, cy: 0.715, d: 0.27, card: [0.4356, 0.5422, 0.5583, 0.9256] },     // d: seal diameter as a fraction of the frame height
  port: { cx: 0.4925, cy: 0.6, d: 0.1154, card: [0.36, 0.5192, 0.625, 0.7123] },
};
const CARD = { w: 816, h: 1296, seal: [34, 78, 137, 137] };       // card art space (src/art/cardArt.ts)

interface PieceSpec { id: number; name: string; a: number; b: number; dx: number; dy: number; rot: number; sc: number; origin: 'seal' | 'self'; back?: boolean; }
// The 8 pieces, in the order they arrive. dx/dy are offsets in seal units (512 = the seal's width) the piece starts from.
const PIECES: PieceSpec[] = [
  { id: 1, name: 'Weave rope', a: 0.004, b: 0.052, dx: 0, dy: 0, rot: -75, sc: 1.2, origin: 'seal' },
  { id: 2, name: 'Lettered ring', a: 0.022, b: 0.07, dx: 0, dy: 0, rot: 45, sc: 0.8, origin: 'seal' },
  { id: 3, name: 'Circle rays', a: 0.048, b: 0.09, dx: 0, dy: 0, rot: -35, sc: 0.45, origin: 'seal' },
  { id: 7, name: 'Laurel (left)', a: 0.064, b: 0.094, dx: -150, dy: 90, rot: -70, sc: 0.6, origin: 'self' },
  { id: 8, name: 'Laurel (right)', a: 0.068, b: 0.098, dx: 150, dy: 90, rot: 70, sc: 0.6, origin: 'self' },
  { id: 5, name: 'Book and shield', a: 0.076, b: 0.108, dx: 0, dy: 190, rot: -8, sc: 0.75, origin: 'self' },
  { id: 6, name: 'Gear and nodes', a: 0.092, b: 0.116, dx: 160, dy: 50, rot: 210, sc: 0.65, origin: 'self' },
  { id: 4, name: 'Torch and flame', a: 0.098, b: 0.122, dx: 0, dy: -210, rot: 0, sc: 1.12, origin: 'self' },
];

interface Piece { el: HTMLCanvasElement; s: PieceSpec; ox: number; oy: number; last: string; }
export interface IntroOpts { seal: HTMLImageElement; labels: HTMLImageElement; face: CanvasImageSource; faceW: number; faceH: number; lowEnd: boolean; maskUrl: string; }

const SS = 512;
export class HeroIntro {
  private root = document.createElement('div');
  private glow = document.createElement('i'); private shade = document.createElement('i'); private rig = document.createElement('div'); private glint = document.createElement('i');
  private group = document.createElement('div'); private under = document.createElement('i'); private plate = document.createElement('i'); private faceC = document.createElement('canvas');
  private motes: HTMLElement[] = [];
  private pieces: Piece[] = [];
  private g = { vw: 0, vh: 0, set: 'lg' as SetId, cx1: 0, cy1: 0, d1: 0, ax: 0, ay: 0, ad: 0, cl: 0, ct: 0, cw: 0, ch: 0, ccx: 0, ccy: 0, sx: 0, sy: 0, sd: 0, ux: 0, uy: 0, uw: 0, uh: 0 };
  private P = -1; private shown = true; private built = false;
  constructor(private host: HTMLElement, private o: IntroOpts) { this.build(); }

  get active() { return this.shown; }

  private build() {
    const o = this.o, r = this.root;
    r.id = 'intro'; r.setAttribute('aria-hidden', 'true');
    // ---- cut the seal into its pieces (pixel partition: every opaque pixel belongs to exactly one piece)
    const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const sc = mk(SS, SS), lc = mk(SS, SS), sx = sc.getContext('2d', { willReadFrequently: true })!, lx = lc.getContext('2d', { willReadFrequently: true })!;
    sx.drawImage(o.seal, 0, 0, SS, SS); lx.drawImage(o.labels, 0, 0, SS, SS);
    const S = sx.getImageData(0, 0, SS, SS).data, Lb = lx.getImageData(0, 0, SS, SS).data;
    this.rig.className = 'iRig';
    for (const s of PIECES) {
      let x0 = SS, y0 = SS, x1 = 0, y1 = 0;
      for (let y = 0; y < SS; y++) for (let x = 0; x < SS; x++) if (Lb[(y * SS + x) * 4] === s.id) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1, c = mk(w, h), cx = c.getContext('2d')!, im = cx.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * SS + x + x0) * 4; if (Lb[i] === s.id) { const j = (y * w + x) * 4; im.data[j] = S[i]; im.data[j + 1] = S[i + 1]; im.data[j + 2] = S[i + 2]; im.data[j + 3] = S[i + 3]; } }
      cx.putImageData(im, 0, 0);
      c.className = 'iPiece'; c.style.cssText = `left:${x0}px;top:${y0}px;width:${w}px;height:${h}px;transform-origin:${s.origin === 'seal' ? SS / 2 - x0 : w / 2}px ${s.origin === 'seal' ? SS / 2 - y0 : h / 2}px`;
      this.rig.appendChild(c); this.pieces.push({ el: c, s, ox: x0, oy: y0, last: '' });
    }
    this.glint.className = 'iGlint'; this.glint.style.cssText = `-webkit-mask-image:url(${o.maskUrl});mask-image:url(${o.maskUrl})`; this.rig.appendChild(this.glint);
    // ---- the ID (card shape, then its face), tilted as one group
    this.group.className = 'iGroup'; this.under.className = 'iUnder'; this.plate.className = 'iPlate'; this.faceC.className = 'iFace';
    this.faceC.width = o.faceW; this.faceC.height = o.faceH; this.faceC.getContext('2d')!.drawImage(o.face, 0, 0, o.faceW, o.faceH);
    this.group.append(this.under, this.plate, this.faceC);
    // ---- atmosphere: a halo and a few slow motes (fewer on weak devices)
    this.glow.className = 'iGlow'; this.shade.className = 'iShade';
    const n = o.lowEnd ? 6 : 14;
    for (let i = 0; i < n; i++) { const m = document.createElement('i'); m.className = 'iMote'; this.motes.push(m); }
    r.append(this.glow, this.group, this.shade, this.rig, ...this.motes);
    this.host.appendChild(r); this.built = true;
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
    this.P = -1;       // force a repaint
  }

  update(P: number, handoffReady: boolean) {
    if (!this.built) return;
    const g = this.g; if (!g.vw) return;
    const on = P < HAND + 0.012;
    if (on !== this.shown) { this.shown = on; this.root.style.display = on ? '' : 'none'; if (!on) this.P = -1; }
    if (!on) return;
    const fade = handoffReady ? 1 - range(P, 0.367, 0.373) : 1;
    const key = P + '|' + fade; if (key === String(this.P)) return; this.P = key as unknown as number;
    this.root.style.opacity = fade < 1 ? fade.toFixed(3) : '';
    // ---------------------------------------------------------------- scene 1: the pieces
    for (const pc of this.pieces) {
      const s = pc.s, t = range(P, s.a, s.b), e = s.origin === 'seal' ? ease(t) : outBack(t, 0.9), inv = 1 - e;
      const op = clamp(t * 2.4), k = lerp(s.sc, 1, e), rot = s.rot * inv, tx = s.dx * inv, ty = s.dy * inv;
      const v = t <= 0 ? 'x' : t >= 1 ? 'f' : `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${k.toFixed(4)})`;
      if (v === pc.last && t > 0 && t < 1) continue; if (v === pc.last) continue;
      pc.last = v; pc.el.style.opacity = t <= 0 ? '0' : op >= 1 ? '1' : op.toFixed(3); pc.el.style.transform = v === 'f' || v === 'x' ? '' : v;
    }
    // ---------------------------------------------------------------- where the seal is
    const glide = ease(range(P, 0.125, 0.17)), tc = range(P, 0.27, HAND);
    let cx = lerp(g.cx1, g.ax, glide), cy = lerp(g.cy1, g.ay, glide), d = lerp(g.d1, g.ad, glide);
    const lock = Math.sin(Math.PI * range(P, 0.112, 0.135)) * 0.02;                                  // a tiny pulse when the last piece clicks in
    const floatK = range(P, 0.17, 0.2) * (1 - range(P, 0.27, 0.3)), ph = P * 150;
    cy += Math.sin(ph) * g.ad * 0.012 * floatK; cx += Math.sin(ph * 0.7 + 1) * g.ad * 0.006 * floatK;
    // ---------------------------------------------------------------- scene 3: the ID grows out of the seal
    const morph = ease(range(tc, 0.04, 0.5)), iris = ease(range(tc, 0.22, 0.86)), settle = ease(range(tc, 0.1, 0.92)), travel = ease(range(tc, 0.3, 0.84));
    const rx = 16 * (1 - settle), ry = -20 * (1 - settle), gsc = lerp(0.9, 1, settle);
    const gm = new DOMMatrix(); gm.translateSelf(g.ccx, g.ccy); const pm = new DOMMatrix(); pm.m34 = -1 / 1000; gm.multiplySelf(pm); gm.rotateSelf(rx, ry, 0); gm.scaleSelf(gsc); gm.translateSelf(-g.ccx, -g.ccy);
    const showId = tc > 0;
    this.group.style.display = showId ? '' : 'none';
    if (showId) {
      this.group.style.transform = gm.toString();
      // circle (the seal's footprint) -> rounded card shape, as one clip-path inside the union box
      const r0 = (g.ad * 0.96) / 2, L0 = g.ax - r0 - g.ux, T0 = g.ay - r0 - g.uy, R0 = g.uw - (L0 + 2 * r0), B0 = g.uh - (T0 + 2 * r0);
      const L1 = g.cl - g.ux, T1 = g.ct - g.uy, R1 = g.uw - (L1 + g.cw), B1 = g.uh - (T1 + g.ch), rc = g.cw * 0.045;
      this.plate.style.clipPath = `inset(${lerp(T0, T1, morph).toFixed(1)}px ${lerp(R0, R1, morph).toFixed(1)}px ${lerp(B0, B1, morph).toFixed(1)}px ${lerp(L0, L1, morph).toFixed(1)}px round ${lerp(r0, rc, morph).toFixed(1)}px)`;
      this.under.style.opacity = (range(tc, 0.3, 0.8) * 0.9).toFixed(3);
      // iris from the seal's slot outwards, with a soft edge
      const R = Math.hypot(g.cw, g.ch) * 1.05 * iris, edge = Math.max(8, g.cw * 0.14);
      const f = this.faceC.style, sl = CARD.seal;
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
    const k = (sd / SS) * (1 + lock);
    this.rig.style.transform = `translate(${(sx - SS / 2).toFixed(1)}px,${(sy - SS / 2).toFixed(1)}px) perspective(1400px) rotateY(${tilt.toFixed(2)}deg) scale(${k.toFixed(4)})`;
    // glint across the finished seal, masked to the seal's own shape
    const gl = range(P, 0.118, 0.152);
    this.glint.style.opacity = gl <= 0 || gl >= 1 ? '0' : (Math.sin(Math.PI * gl) * 0.9).toFixed(3);
    this.glint.style.backgroundPosition = `${(lerp(-120, 220, gl)).toFixed(1)}% 0`;
    // ---------------------------------------------------------------- atmosphere
    const halo = range(P, 0.1, 0.17) * (1 - range(P, 0.3, 0.37)), br = 0.8 + 0.2 * Math.sin(P * 95);
    const gs = this.glow.style, gd = d * 2.5; gs.width = gs.height = gd.toFixed(0) + 'px'; gs.transform = `translate(${(cx - gd / 2).toFixed(1)}px,${(cy - gd / 2).toFixed(1)}px)`; gs.opacity = (halo * br).toFixed(3);
    const sh = this.shade.style, sw = d * 0.8, sa = range(P, 0.06, 0.12) * (1 - range(P, 0.27, 0.34));
    sh.width = sw.toFixed(0) + 'px'; sh.height = (sw * 0.16).toFixed(0) + 'px'; sh.transform = `translate(${(cx - sw / 2).toFixed(1)}px,${(cy + d * 0.58).toFixed(1)}px)`; sh.opacity = (sa * 0.5).toFixed(3);
    const ma = range(P, 0.08, 0.16) * (1 - range(P, 0.3, 0.36));
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i], a = (i * 2.399) % (Math.PI * 2), rr = (0.55 + ((i * 0.37) % 0.9)) * g.d1 * 0.62, drift = (P * (0.5 + (i % 5) * 0.22) * 6 + i) % 1;
      const x = lerp(g.cx1, g.ax, glide) + Math.cos(a) * rr, y = lerp(g.cy1, g.ay, glide) + Math.sin(a) * rr * 0.7 - drift * g.d1 * 0.35 + g.d1 * 0.17;
      m.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; m.style.opacity = (ma * Math.sin(Math.PI * drift) * 0.7).toFixed(3);
    }
  }
}
