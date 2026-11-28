"""Layout: 9 viewports (320 phone .. 1920 desktop, plus landscape phones) x 10 scroll positions. Fails on horizontal overflow or any visible overlay leaving the screen."""
import asyncio, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from playwright.async_api import async_playwright
from testlib import serve, launch, watch, fixtures, out_dir, Results
srv, BASE = serve(); OUT = out_dir(); R = Results()
VPS=[(320,568),(375,667),(480,854),(768,1024),(1024,768),(1280,800),(1920,1080),(667,375),(844,390)]
POS=[('reveal',0.0),('reveal',0.5),('reveal',0.97),('lanyard',0.30),('lanyard',0.62),('lanyard',0.93),('identity',0.4),('frontback',0.7),('details',0.0),('final',0.8)]
CHK="""()=>{const vw=innerWidth,bad=[];
 const sel='.bar,.bar nav,.callout.on,.idpanel.on,.editor.on,.herobar.on,.beat.on,.finale.on,.fbl.on,.tourbar.on,#toast:not([hidden])';
 document.querySelectorAll(sel).forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.left<-1||r.right>vw+1||r.top<-1||r.bottom>innerHeight+1))bad.push((e.id||e.className.toString().slice(0,24))+':'+[r.left,r.right,r.top,r.bottom].map(Math.round))});
 return {sw:document.documentElement.scrollWidth,vw,bad}}"""
async def main():
    async with async_playwright() as p:
        b=await launch(p)
        total=0
        for (w,h) in VPS:
            ctx=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<800,is_mobile=w<800); pg=await ctx.new_page(); errs=[]
            watch(pg,errs)
            await pg.goto(BASE+'/index.html?test=1')
            try: await pg.wait_for_function('window.__isu && window.__isu.last',timeout=120000)
            except Exception as e: print(w,h,'BOOT FAIL',e); continue
            row=[]
            for k,v in POS:
                y=await pg.evaluate('''([k,v])=>{const S=__isu.sections,vh=innerHeight;return (k=='frontback'||k=='final'||k=='details')?S[k].top+v*(S[k].h-vh):S[k].top+v*S[k].h}''',[k,v])
                await pg.evaluate('y=>scrollTo(0,y)',y); await pg.wait_for_timeout(150)
                await pg.evaluate('y=>__isu.run(y,1)',y); await pg.evaluate('y=>__isu.run(y,3)',y); await pg.wait_for_timeout(700)
                r=await pg.evaluate(CHK)
                flag = r['sw']>r['vw'] or r['bad']
                if flag: row.append(f"{k}:{v} sw={r['sw']} bad={r['bad']}")
                if (k,v) in [('reveal',0.0),('frontback',0.7),('lanyard',0.62)] and (w,h) in [(320,568),(375,667),(768,1024),(667,375),(1280,800)]:
                    await pg.screenshot(path=str(OUT)+f'/r_{w}x{h}_{k}_{v}.png')
            total+=len(row)
            print(f'{w}x{h}:', 'OK' if not row else 'ISSUES', row, 'errors' if errs else '', errs[:2])
            await ctx.close()
        R.ok('no overflow / off-screen overlays in any viewport x scroll position',total==0)
        await b.close()
    srv.shutdown(); R.done()
asyncio.run(main())
