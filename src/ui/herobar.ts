// Play / pause / replay / skip for the intro. The hero stays scroll-driven: "playing" simply scrolls the page
// through the Reveal section at a steady pace, so the baked frame sequence and its timing are untouched.
export const AUTO_SECONDS = 18;                       // length of the auto-played intro
type State = 'idle' | 'playing' | 'paused';

/** the Reveal section in document coordinates; `end` is the finished "Ready to wear" pose */
export function heroRange() {
  const el = document.getElementById('reveal'); if (!el) return { top: 0, end: 0 };
  const top = el.getBoundingClientRect().top + scrollY; return { top, end: top + el.offsetHeight * 0.98 };
}

export class HeroBar {
  private state: State = 'idle'; private raf = 0; private last = 0; private y = 0; private key = '';
  private bar = document.getElementById('herobar')!; private play = document.getElementById('hbPlay') as HTMLButtonElement; private skipBtn = document.getElementById('hbSkip') as HTMLButtonElement;
  private p = 0; private inHero = true;
  constructor(private reduced: MediaQueryList, private onSkip: () => void) {
    this.play.addEventListener('click', () => this.toggle());
    this.skipBtn.addEventListener('click', () => { this.stop(); this.onSkip(); });
    // any manual scrolling input hands control back to the reader
    // (events that come from the control bar itself are skipped: they are the reader pressing Pause, and the button's own click
    //  handles it. Pausing here first made the click toggle straight back to "playing" on touch screens and with the Space key.)
    for (const ev of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(ev, e => {
      if (this.state !== 'playing' || (e.target as Element | null)?.closest?.('#herobar')) return;
      if (e instanceof KeyboardEvent && !/^(Arrow|Page|Home|End| )/.test(e.key)) return;
      this.pause();
    }, { passive: true });
  }
  private toggle() {
    if (this.reduced.matches) return;
    if (this.state === 'playing') return this.pause();
    const { top, end } = heroRange();
    if (this.state === 'idle' && this.p >= 0.97) scrollTo(0, top);          // replay from the start
    this.y = scrollY; if (this.y >= end - 2) this.y = top;
    this.state = 'playing'; this.last = performance.now(); this.key = ''; this.render(); this.raf = requestAnimationFrame(t => this.step(t));
  }
  private step(t: number) {
    this.raf = 0; if (this.state !== 'playing') return;
    if (Math.abs(scrollY - this.y) > 4) return this.pause();                // the reader scrolled: yield
    const { top, end } = heroRange(), dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    this.y = Math.min(end, this.y + ((end - top) / AUTO_SECONDS) * dt); scrollTo(0, this.y);
    if (this.y >= end) { this.state = 'idle'; this.key = ''; this.render(); return; }
    this.raf = requestAnimationFrame(t2 => this.step(t2));
  }
  pause() { if (this.state === 'playing') { this.state = 'paused'; cancelAnimationFrame(this.raf); this.raf = 0; this.key = ''; this.render(); } }
  stop() { this.state = 'idle'; cancelAnimationFrame(this.raf); this.raf = 0; this.key = ''; this.render(); }
  /** called from the scroll loop; cheap (string compare) unless something changed */
  update(inHero: boolean, p: number) { this.inHero = inHero; this.p = p; this.render(); }
  private render() {
    const atEnd = this.p >= 0.97, red = this.reduced.matches, k = `${this.inHero}|${this.state}|${atEnd}|${red}`;
    if (k === this.key) return; this.key = k;
    this.bar.classList.toggle('on', this.inHero);
    this.play.hidden = red;                                                 // reduced motion: no auto-playing scroll
    this.play.textContent = this.state === 'playing' ? 'Pause' : this.state === 'paused' ? 'Resume' : atEnd ? 'Replay intro' : 'Play intro';
    this.skipBtn.hidden = atEnd;
  }
}
