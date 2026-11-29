import asyncio, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from playwright.async_api import async_playwright
from testlib import serve, launch, out_dir, Results, IGNORE
srv, BASE = serve(); URL = BASE + '/index.html'; OUT = str(out_dir()); R = Results()
ARGS=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--use-gl=angle']
async def new(b,**kw):
    ctx=await b.new_context(viewport={'width':1280,'height':800},**kw); pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and not any(x in m.text for x in IGNORE) else None)
    return ctx,pg,errs
async def main():
    async with async_playwright() as p:
        b=await launch(p)
        # 1. normal: request counts, forward/back scrubbing
        ctx,pg,errs=await new(b); reqs=[]
        pg.on('request',lambda r:reqs.append(r.url) if 'frame_' in r.url else None)
        await pg.goto(URL); await pg.wait_for_function("document.documentElement.classList.contains('ready')",timeout=60000)
        await pg.wait_for_timeout(300)
        n0=len(reqs); gl0=await pg.evaluate('!!__isu.gfx'); print('frames requested at load:',n0,'of 60; gl built:',gl0)
        R.ok('lazy: only part of the sequence is requested at load, and WebGL is not built yet', 0<n0<60 and not gl0)
        await pg.wait_for_timeout(3000); print('after 3s idle:',len(reqs))
        H=await pg.evaluate("__isu.sections.reveal.h")
        seqs=[]
        for f in [0.1,0.2,0.3,0.4,0.5]:
            await pg.evaluate(f'scrollTo(0,{f*H})'); await pg.wait_for_timeout(600); seqs.append(await pg.evaluate('__isu.seq.frame'))
        print('down:',seqs); R.ok('scrubbing forward advances the frame', all(a<=b for a,b in zip(seqs,seqs[1:])) and seqs[-1]>seqs[0])
        back=[]
        for f in [0.4,0.3,0.2,0.1,0.0]:
            await pg.evaluate(f'scrollTo(0,{f*H})'); await pg.wait_for_timeout(600); back.append(await pg.evaluate('__isu.seq.frame'))
        glh=await pg.evaluate("document.documentElement.classList.contains('gl-on')"); print('up  :',back,'gl-on:',glh)
        R.ok('scrubbing back rewinds to frame 0 with WebGL off', all(a>=b for a,b in zip(back,back[1:])) and back[-1]==0 and not glh)
        # go past hero -> gl-on; return -> off
        await pg.evaluate(f'scrollTo(0,{H*1.05})'); await pg.wait_for_function("document.documentElement.classList.contains('gl-on')",timeout=60000)
        R.ok('scrolling past the hero turns WebGL on', True); print('frames requested total',len(reqs))
        await pg.evaluate(f'scrollTo(0,{H*0.5})'); await pg.wait_for_timeout(800); gb=await pg.evaluate("document.documentElement.classList.contains('gl-on')"); R.ok('returning to the hero turns WebGL off', not gb)
        print('errors:',errs); R.ok('hero: no page or console errors', not errs); await ctx.close()
        # 2. frames blocked -> static fallback
        ctx,pg,errs=await new(b); await pg.route('**/assets/animation/frame_*',lambda r:r.abort()); await pg.route('**/assets/animation/*/frame_*',lambda r:r.abort())
        await pg.goto(URL); await pg.wait_for_function("document.documentElement.classList.contains('ready')",timeout=60000)
        await pg.wait_for_function("document.documentElement.classList.contains('seq-fail')",timeout=20000)
        await pg.wait_for_timeout(500); await pg.screenshot(path=OUT+'/t_fail.png'); pe=[e for e in errs if e.startswith('PAGEERR')]; print('fail ok; errors:',errs[:3]); R.ok('blocked frames: static poster takes over, no uncaught errors', not pe); await ctx.close()
        # 3. reduced motion
        ctx,pg,errs=await new(b,reduced_motion='reduce'); reqs=[]
        pg.on('request',lambda r:reqs.append(r.url) if 'frame_' in r.url else None)
        await pg.goto(URL); await pg.wait_for_function("document.documentElement.classList.contains('ready')",timeout=60000); await pg.wait_for_timeout(800)
        await pg.screenshot(path=OUT+'/t_reduced.png'); rh=await pg.evaluate("__isu.sections.reveal.h"); print('reduced: frames requested',len(reqs),'height',rh,'errors',errs); R.ok('reduced motion: no frame requests, short static hero, no errors', len(reqs)==0 and rh<1.6*800 and not errs); await ctx.close()
        await b.close()
asyncio.run(main()); srv.shutdown(); R.done()
