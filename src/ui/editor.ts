// The "Make it yours" editor: field handling + validation, photo upload UI, reset confirmation.
// It owns the card data and the two 2D card canvases; WebGL (if present) just mirrors them through `onChange`.
// Redraws are batched to one per animation frame, and only the side that changed is repainted.
import { CardData, DEFAULT_CARD, CardImages, drawFront, drawBack } from '../art/cardArt';
import { processPhoto, PhotoError, PHOTO_MAX_BYTES } from '../art/photo';

export interface Sides { front: boolean; back: boolean; }
type Key = Exclude<keyof CardData, 'photo'>;
interface Field { id: string; key: Key; side: 'front' | 'back'; check?: (v: string) => string; }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
const clean = (v: string) => v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

function validDate(v: string) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v); if (!m) return false;
  const mo = +m[1], d = +m[2], y = +m[3], t = new Date(y, mo - 1, d);
  return y >= 1900 && y <= new Date().getFullYear() && t.getMonth() === mo - 1 && t.getDate() === d;
}
const FIELDS: Field[] = [
  { id: 'f-name', key: 'name', side: 'front' },
  { id: 'f-number', key: 'number', side: 'front', check: v => /^[A-Za-z0-9\- ]*$/.test(v) ? '' : 'Use letters, numbers and dashes only.' },
  { id: 'f-college', key: 'college', side: 'front' },
  { id: 'f-contact', key: 'contact', side: 'back' },
  { id: 'f-contactNo', key: 'contactNo', side: 'back', check: v => /^[0-9+()\-\s]*$/.test(v) ? '' : 'Use digits, spaces, + ( ) or - only.' },
  { id: 'f-address', key: 'address', side: 'back' },
  { id: 'f-birth', key: 'birth', side: 'back', check: v => !v || validDate(v) ? '' : 'Use MM/DD/YYYY, for example 03/14/2004.' },
];

export class Editor {
  data: CardData = { ...DEFAULT_CARD };
  private ac = new AbortController();
  private pending: Sides = { front: false, back: false };
  private raf = 0; private statusTimer = 0; private srTimer = 0; private photoToken = 0; private busy = false;
  private els = {
    root: $('editor')!, toggle: $('edToggle')!, photoIn: $<HTMLInputElement>('f-photo')!, pick: $<HTMLButtonElement>('ph-pick')!, remove: $<HTMLButtonElement>('ph-remove')!,
    prev: $<HTMLCanvasElement>('ph-prev')!, msg: $('ph-msg')!, err: $('ph-err')!, box: $('photoBox')!, status: $('edStatus')!, sr: $('edSr')!, reset: $<HTMLButtonElement>('edReset')!, dlg: $<HTMLDialogElement>('confirmDlg'),
  };

  constructor(private im: CardImages, private fx: CanvasRenderingContext2D, private bx: CanvasRenderingContext2D, private onChange: (s: Sides) => void) {
    const sig = { signal: this.ac.signal };
    for (const f of FIELDS) {
      const el = $<HTMLInputElement | HTMLTextAreaElement>(f.id); if (!el) continue;
      const ct = $('ct-' + f.key), max = el.maxLength;
      const update = () => {
        const v = clean(el.value);
        (this.data as unknown as Record<string, unknown>)[f.key] = v || DEFAULT_CARD[f.key];
        if (ct && max > 0) { ct.textContent = `${el.value.length}/${max}`; ct.classList.toggle('near', el.value.length >= max * 0.9); }
        const msg = f.check ? f.check(v) : ''; const hint = $('er-' + f.key);
        if (hint) hint.textContent = msg; el.setAttribute('aria-invalid', msg ? 'true' : 'false');
        this.touch(f.side);
      };
      el.addEventListener('input', update, sig); if (ct && max > 0) ct.textContent = `${el.value.length}/${max}`;
    }
    const e = this.els;
    e.pick.addEventListener('click', () => e.photoIn.click(), sig);
    e.photoIn.addEventListener('change', () => { const f = e.photoIn.files?.[0]; e.photoIn.value = ''; if (f) void this.setPhoto(f); }, sig);
    e.remove.addEventListener('click', () => { this.clearPhoto(); this.say(e.msg, 'Photo removed. The sample portrait is back.'); e.pick.focus(); }, sig);
    // drag & drop onto the photo box
    e.box.addEventListener('dragover', ev => { ev.preventDefault(); e.box.classList.add('drop'); }, sig);
    e.box.addEventListener('dragleave', () => e.box.classList.remove('drop'), sig);
    e.box.addEventListener('drop', ev => { ev.preventDefault(); e.box.classList.remove('drop'); const f = ev.dataTransfer?.files?.[0]; if (f) void this.setPhoto(f); }, sig);
    e.reset.addEventListener('click', () => void this.reset(), sig);
    if (matchMedia('(max-width: 700px)').matches) this.setCollapsed(true);   // keep both cards visible on phones
    e.toggle.addEventListener('click', () => this.setCollapsed(!e.root.classList.contains('collapsed')), sig);
    e.root.addEventListener('wheel', ev => ev.stopPropagation(), { passive: true, signal: this.ac.signal });   // scrolling inside the form must not scrub the story
  }

  setCollapsed(c: boolean) { const e = this.els; e.root.classList.toggle('collapsed', c); e.toggle.textContent = c ? 'Show' : 'Hide'; e.toggle.setAttribute('aria-expanded', String(!c)); }
  private say(el: HTMLElement, t: string) { el.textContent = t; }

  // ---- batched redraw
  private touch(side: 'front' | 'back') {
    this.pending[side] = true;
    const s = this.els.status; s.textContent = 'Updating preview…'; s.classList.add('busy'); clearTimeout(this.statusTimer);
    if (!this.raf) this.raf = requestAnimationFrame(() => this.flush());
  }
  private flush() {
    this.raf = 0; const p = this.pending; this.pending = { front: false, back: false };
    try {
      if (p.front) drawFront(this.fx, this.im, this.data);
      if (p.back) drawBack(this.bx, this.im, this.data);
      this.onChange(p);
    } catch (e) { console.error('card redraw failed', e); }
    const s = this.els.status; s.textContent = 'Preview updated'; s.classList.remove('busy');
    clearTimeout(this.statusTimer); this.statusTimer = window.setTimeout(() => { s.textContent = ''; }, 2500);
    clearTimeout(this.srTimer);   // debounced so screen readers are not flooded by every keystroke
    this.srTimer = window.setTimeout(() => { this.els.sr.textContent = 'Card preview updated'; this.srTimer = window.setTimeout(() => { this.els.sr.textContent = ''; }, 3000); }, 900);
  }
  /** paint everything now (first draw, mode switches) */
  refresh() { this.pending = { front: true, back: true }; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.flush(); }

  // ---- photo
  private async setPhoto(file: File) {
    const e = this.els, tok = ++this.photoToken;
    e.err.textContent = ''; this.say(e.msg, 'Processing photo…'); e.pick.disabled = true; this.busy = true;
    try {
      const r = await processPhoto(file);
      if (tok !== this.photoToken) { r.canvas.width = 0; return; }             // a newer pick superseded this one
      this.releasePhoto(); this.data.photo = r.canvas;
      e.prev.hidden = false; const px = e.prev.getContext('2d')!; px.clearRect(0, 0, e.prev.width, e.prev.height); px.drawImage(r.canvas, 0, 0, e.prev.width, e.prev.height);
      e.remove.hidden = false; e.pick.textContent = 'Replace photo'; e.box.classList.add('has');
      const kb = r.bytes / 1024; this.say(e.msg, `${r.name} · ${r.srcW} × ${r.srcH} px, ${kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.round(kb) + ' KB'}${r.srcW !== r.canvas.width || r.srcH !== r.canvas.height ? ', cropped and resized for the card' : ''}`);
      this.touch('front');
    } catch (err) {
      if (tok !== this.photoToken) return;
      this.say(e.msg, '');
      e.err.textContent = err instanceof PhotoError ? err.message : `That photo could not be used (${PHOTO_MAX_BYTES / 1048576} MB limit, JPEG/PNG/WebP/GIF/AVIF). Please try another.`;
      if (!(err instanceof PhotoError)) console.error(err);
    } finally { if (tok === this.photoToken) { e.pick.disabled = false; this.busy = false; } }
  }
  private releasePhoto() { const p = this.data.photo; if (p instanceof HTMLCanvasElement) p.width = 0; this.data.photo = null; }   // frees the backing store now
  private clearPhoto() {
    const e = this.els; this.photoToken++; this.releasePhoto();
    e.prev.hidden = true; e.remove.hidden = true; e.pick.textContent = 'Choose photo'; e.box.classList.remove('has'); e.err.textContent = ''; e.pick.disabled = false;
    this.touch('front');
  }

  // ---- reset (confirmed)
  hasChanges() { return !!this.data.photo || FIELDS.some(f => { const el = $<HTMLInputElement>(f.id); return !!el && el.value.trim() !== ''; }); }
  private confirm(): Promise<boolean> {
    const d = this.els.dlg;
    if (!d || typeof d.showModal !== 'function') return Promise.resolve(window.confirm('Clear everything you entered, including the photo?'));
    return new Promise(res => { d.returnValue = ''; d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true }); d.showModal(); });
  }
  private async reset() {
    if (!this.hasChanges()) { this.say(this.els.msg, ''); const s = this.els.status; s.textContent = 'Nothing to reset'; clearTimeout(this.statusTimer); this.statusTimer = window.setTimeout(() => { s.textContent = ''; }, 2000); return; }
    if (!(await this.confirm())) return;
    this.releasePhoto(); this.data = { ...DEFAULT_CARD };
    for (const f of FIELDS) {
      const el = $<HTMLInputElement>(f.id); if (!el) continue; el.value = ''; el.setAttribute('aria-invalid', 'false');
      const ct = $('ct-' + f.key); if (ct) { ct.textContent = `0/${el.maxLength}`; ct.classList.remove('near'); }
      const h = $('er-' + f.key); if (h) h.textContent = '';
    }
    this.clearPhoto(); this.say(this.els.msg, '');
    this.pending = { front: true, back: true }; this.touch('front');
  }

  get isBusy() { return this.busy; }
  dispose() { this.ac.abort(); cancelAnimationFrame(this.raf); clearTimeout(this.statusTimer); clearTimeout(this.srTimer); this.releasePhoto(); }
}
