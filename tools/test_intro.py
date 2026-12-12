"""Hero V2 intro: the seal's 8 pieces recompose to assets/raw/seal.png, scrolling back replays the intro exactly, the DOM card and the frame sequence's 3D card line up at the hand-off, reduced motion skips it."""
import asyncio, sys, pathlib, io, base64
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright
from testlib import serve, launch, watch, Results, ROOT
srv, BASE = serve(); R = Results()
SEAL = np.array(Image.open(ROOT / 'assets/raw/seal.png').convert('RGBA')).astype(int)
SCROLL = '(p)=>{const S=__isu.sections.reveal;scrollTo(0,S.top+p*S.h)}'
def band(png, h, w):
    a = np.array(Image.open(io.BytesIO(png)).convert('RGB')).astype(int)
    m = (a[..., 1] > a[..., 0] + 45) & (a[..., 1] > a[..., 2] + 30) & (a[..., 1] > 90); m[:int(h * .45)] = False; m[:, :int(w * .3)] = False; m[:, int(w * .7):] = False
    ys, xs = np.where(m); return xs.min(), ys.min(), xs.max(), ys.max()
async def main():
    async with async_playwright() as p:
        b = await launch(p)
        for name, (w, h) in {'desktop': (1280, 720), 'mobile': (390, 844)}.items():
            pg = await (await b.new_context(viewport={'width': w, 'height': h})).new_page(); errs = []; watch(pg, errs)
            await pg.goto(BASE + '/index.html?test=1'); await pg.wait_for_function("document.documentElement.classList.contains('ready')", timeout=90000)
            n = await pg.evaluate("document.querySelectorAll('#intro .iPiece').length"); R.ok(f'{name}: seal is cut into its parts (>= 8 pieces)', n >= 8, str(n))
            if name == 'desktop':
                d = await pg.evaluate("""()=>{const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
                  document.querySelectorAll('#intro .iPiece').forEach(e=>x.drawImage(e,parseFloat(e.style.left),parseFloat(e.style.top)));return c.toDataURL()}""")
                rec = np.array(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGBA')).astype(int)
                op = SEAL[..., 3] > 0; diff = np.abs(rec - SEAL)[op].max()
                R.ok('pieces recompose to the original seal (max channel difference <= 2)', diff <= 2 and (rec[..., 3][~op] == 0).all(), f'max diff {diff}')
            # scene 1 -> 3, forward then reverse: identical picture at the same progress
            shots = {}
            for pr in (0.06, 0.2, 0.31, 0.42):
                await pg.evaluate(SCROLL, pr); await pg.wait_for_timeout(700); shots[pr] = await pg.screenshot()
            await pg.evaluate(SCROLL, 0.7); await pg.wait_for_timeout(900)
            for pr in (0.42, 0.31, 0.2, 0.06):
                await pg.evaluate(SCROLL, pr); await pg.wait_for_timeout(700); s = await pg.screenshot()
                A = np.array(Image.open(io.BytesIO(shots[pr])).convert('RGB')).astype(int); B = np.array(Image.open(io.BytesIO(s)).convert('RGB')).astype(int)
                R.ok(f'{name}: reverse scroll reproduces P={pr}', np.abs(A - B).mean() < 0.6, f'mean diff {np.abs(A - B).mean():.3f}')
            # hand-off: DOM card (before) and 3D card (after) occupy the same place
            await pg.evaluate(SCROLL, 0.478); await pg.wait_for_timeout(1500); dom = band(await pg.screenshot(), h, w)
            await pg.evaluate('document.getElementById("intro").style.visibility="hidden"'); await pg.evaluate(SCROLL, 0.4845); await pg.wait_for_timeout(1500); d3 = band(await pg.screenshot(), h, w)
            off = max(abs(int(x) - int(y)) for x, y in zip(dom, d3)); R.ok(f'{name}: DOM card and 3D card align at the hand-off (<= 4 px)', off <= 4, f'{dom} vs {d3}')
            await pg.evaluate('document.getElementById("intro").style.visibility=""')
            await pg.evaluate(SCROLL, 0.56); await pg.wait_for_timeout(600)
            R.ok(f'{name}: intro layer is removed after the hand-off', await pg.evaluate("getComputedStyle(document.getElementById('intro')).display") == 'none')
            R.ok(f'{name}: no console/page errors', not errs, str(errs))
        rc = await b.new_context(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce'); pg = await rc.new_page()
        await pg.goto(BASE + '/index.html'); await pg.wait_for_function("document.documentElement.classList.contains('ready')", timeout=90000)
        R.ok('reduced motion: intro layers are not shown', await pg.evaluate("!document.getElementById('intro')||getComputedStyle(document.getElementById('intro')).display==='none'"))
        await b.close()
    R.done()
asyncio.run(main())
