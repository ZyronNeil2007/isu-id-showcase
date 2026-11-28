// One polite, non-blocking status message (errors that should be seen but must not stop the page).
let timer = 0;
export function toast(msg: string, ms = 6000) {
  const el = document.getElementById('toast'); if (!el) { console.warn(msg); return; }
  el.textContent = msg; el.hidden = false; clearTimeout(timer); timer = window.setTimeout(() => { el.hidden = true; }, ms);
}
