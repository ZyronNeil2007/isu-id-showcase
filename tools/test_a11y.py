"""Intro controls (play/pause/resume/skip/replay), keyboard access, aria-hidden on inactive overlays, reduced motion, and (if axe-core is installed) WCAG A/AA audits."""
import asyncio, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from playwright.async_api import async_playwright
from testlib import serve, launch, watch, fixtures, out_dir, Results
srv, BASE = serve(); OUT = out_dir(); R = Results()
import os
AXE_JS=pathlib.Path(__file__).resolve().parent.parent/'node_modules'/'axe-core'/'axe.min.js'
AXE=AXE_JS.read_text() if AXE_JS.exists() else None   # optional: npm i -D axe-core
async def axe(pg,label,tags=('wcag2a','wcag2aa')):
    if not AXE: print('axe-core not installed: skipping',label); return []
    await pg.evaluate(AXE)
    r=await pg.evaluate("async(t)=>{const r=await axe.run(document,{runOnly:{type:'tag',values:t}});return r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,ex:v.nodes.slice(0,3).map(n=>n.target.join(' ')+' :: '+(n.any[0]&&n.any[0].message||'').slice(0,110))}))}",list(tags))
    print('axe',label,'->',len(r),'violation types'); 
    for v in r: print('   ',v['impact'],v['id'],v['n'],v['ex'])
    R.ok('axe: no WCAG A/AA violations ('+label+')', not r)
    return r
async def main():
    async with async_playwright() as p:
        b=await launch(p)
        # -------- hero controls (normal, non-test mode)
        ctx=await b.new_context(viewport={'width':1280,'height':800}); pg=await ctx.new_page(); errs=[]; watch(pg,errs)
        await pg.goto(BASE+'/index.html'); await pg.wait_for_function("document.documentElement.classList.contains('ready')",timeout=90000)
        R.ok('herobar visible in hero', await pg.is_visible('#hbPlay') and await pg.is_visible('#hbSkip'))
        R.ok('initial label', await pg.inner_text('#hbPlay')=='Play intro')
        await pg.click('#hbPlay'); await pg.wait_for_timeout(5500)
        y1=await pg.evaluate('scrollY'); R.ok('play scrolls the hero', y1>200, str(y1)); R.ok('label -> Pause', await pg.inner_text('#hbPlay')=='Pause')
        f1=await pg.evaluate('__isu.seq.frame'); R.ok('frame sequence advances', f1>0, str(f1))
        await pg.click('#hbPlay'); await pg.wait_for_timeout(300); y2=await pg.evaluate('scrollY'); await pg.wait_for_timeout(700); y3=await pg.evaluate('scrollY')
        R.ok('pause holds position', abs(y3-y2)<2, f'{y2}->{y3}'); R.ok('label -> Resume', await pg.inner_text('#hbPlay')=='Resume')
        await pg.click('#hbPlay'); await pg.wait_for_timeout(800); R.ok('resume continues', await pg.evaluate('scrollY')>y3+50)
        await pg.mouse.move(600,400); await pg.mouse.wheel(0,200); await pg.wait_for_timeout(300)
        R.ok('manual wheel pauses playback', await pg.inner_text('#hbPlay')=='Resume')
        await pg.click('#hbSkip'); await pg.wait_for_timeout(2500)
        H=await pg.evaluate("__isu.sections.reveal.top+__isu.sections.reveal.h*0.98"); R.ok('skip reaches finished pose', abs(await pg.evaluate('scrollY')-H)<8, f"{await pg.evaluate('scrollY')} vs {H}")
        R.ok('label -> Replay & skip hidden', await pg.inner_text('#hbPlay')=='Replay intro' and not await pg.is_visible('#hbSkip'))
        await pg.click('#hbPlay'); await pg.wait_for_timeout(1200); R.ok('replay restarts from the top', 0<await pg.evaluate('scrollY')<H-300, str(await pg.evaluate('scrollY')))
        R.ok('progress bar moves', await pg.evaluate("document.getElementById('pbarFill').style.transform")!='scaleX(0)', await pg.evaluate("document.getElementById('pbarFill').style.transform"))
        await pg.evaluate("scrollTo(0,0)"); await pg.wait_for_timeout(500)
        # regression: Pause must work with the Space key (it used to pause, then the click resumed)
        await pg.evaluate("scrollTo(0,0)"); await pg.wait_for_timeout(300)
        await pg.focus('#hbPlay'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(900)
        await pg.keyboard.press('Space'); await pg.wait_for_timeout(300); ya=await pg.evaluate('scrollY'); await pg.wait_for_timeout(800)
        R.ok('Space on the Pause button really pauses', abs(await pg.evaluate('scrollY')-ya)<3 and await pg.inner_text('#hbPlay')=='Resume')
        await pg.keyboard.press('Space'); await pg.wait_for_timeout(300); await pg.keyboard.press('Space'); await pg.wait_for_timeout(200)
        await pg.evaluate("scrollTo(0,0)")
        # aria-hidden on inactive overlays
        R.ok('inactive beats hidden from AT', await pg.evaluate("[...document.querySelectorAll('.beat:not(.on)')].every(e=>e.getAttribute('aria-hidden')==='true')"))
        R.ok('nav marks current section', await pg.evaluate("document.querySelector('.bar nav button[aria-current]')?.dataset.go")=='reveal')
        # keyboard: hidden editor must not be tabbable in hero
        for _ in range(25): await pg.keyboard.press('Tab')
        R.ok('hidden editor not reachable by Tab', not await pg.evaluate("!!document.activeElement.closest('#editor')"))
        # skip link to editor
        await pg.evaluate("document.activeElement.blur(); scrollTo(0,0)"); await pg.keyboard.press('Tab'); 
        t=await pg.evaluate("document.activeElement.textContent"); 
        await pg.keyboard.press('Tab'); t2=await pg.evaluate("document.activeElement.textContent"); pass
        await pg.focus('a[data-go=editor]'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2500)
        R.ok('skip-to-editor lands in the name field', await pg.evaluate("document.activeElement.id")=='f-name', await pg.evaluate("document.activeElement.id"))
        R.ok('focus ring is drawn', await pg.evaluate("getComputedStyle(document.activeElement).outlineStyle")!='none')
        await axe(pg,'editor open @1280')
        await pg.evaluate("document.getElementById('details').scrollIntoView()"); await pg.wait_for_timeout(1500)
        await axe(pg,'details sheet')
        R.ok('no console errors', not errs, str(errs[:3])); await ctx.close()
        # regression: tapping Pause on a touch screen
        tctx=await b.new_context(viewport={'width':390,'height':800},has_touch=True,is_mobile=True); tp=await tctx.new_page()
        await tp.goto(BASE+'/index.html'); await tp.wait_for_function("document.documentElement.classList.contains('ready')",timeout=90000)
        await tp.tap('#hbPlay'); await tp.wait_for_timeout(900); await tp.tap('#hbPlay'); await tp.wait_for_timeout(300); ta=await tp.evaluate('scrollY'); await tp.wait_for_timeout(800)
        R.ok('tapping Pause on a touch screen really pauses', abs(await tp.evaluate('scrollY')-ta)<3 and await tp.inner_text('#hbPlay')=='Resume')
        await tctx.close()
        # -------- reduced motion
        ctx=await b.new_context(viewport={'width':1280,'height':800},reduced_motion='reduce'); pg=await ctx.new_page(); errs=[]; reqs=[]
        watch(pg,errs); pg.on('request',lambda r:reqs.append(r.url) if 'frame_' in r.url else None)
        await pg.goto(BASE+'/index.html'); await pg.wait_for_function("document.documentElement.classList.contains('ready')",timeout=90000); await pg.wait_for_timeout(800)
        R.ok('RM: reduced class + static hero', await pg.evaluate("document.documentElement.classList.contains('reduced')"))
        R.ok('RM: no frame sequence requests', len(reqs)==0, str(len(reqs)))
        R.ok('RM: no autoplay button, skip still offered', not await pg.is_visible('#hbPlay') and await pg.is_visible('#hbSkip'))
        R.ok('RM: shorter hero', await pg.evaluate("__isu.sections.reveal.h")<1.6*800, str(await pg.evaluate("__isu.sections.reveal.h")))
        await pg.screenshot(path=str(OUT/'rm.png'))
        await pg.click('#hbSkip'); await pg.wait_for_timeout(600); R.ok('RM: skip jumps instantly', await pg.evaluate('scrollY')>300)
        R.ok('RM: no errors', not errs, str(errs[:3])); await ctx.close()
        await b.close()
    srv.shutdown(); R.done()
asyncio.run(main())
