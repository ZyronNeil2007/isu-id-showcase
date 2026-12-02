import asyncio, sys, base64, os
from playwright.async_api import async_playwright
# usage: bake_intro.py W H outdir mode P...   mode 'i' = intro frame at hero progress P (card hidden); 'o' = old story p (hands via old rules)
W,H,out,mode=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3],sys.argv[4]; ps=[float(x) for x in sys.argv[5:]]
os.makedirs(out,exist_ok=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--use-gl=angle'])
        pg=await b.new_page(viewport={'width':W,'height':H},device_scale_factor=1)
        pg.on('pageerror',lambda e:print('PAGEERR',e))
        await pg.goto('file:///home/claude/isu-bake/dist/index.html?test=1&hq=1')
        await pg.wait_for_function('window.__isu && window.__isu.last',timeout=300000)
        for pv in ps:
            d=await pg.evaluate('''([pv,mode])=>{const S=__isu.sections.reveal; window.__intro = mode==='i'?pv:undefined; const y=S.top+(mode==='i'?0:Math.min(pv,0.9995))*S.h;
              __isu.run(y,1.0); __isu.run(y,1.0); return document.getElementById('gl').toDataURL('image/png')}''',[pv,mode])
            open(f'{out}/{mode}_{pv:.4f}.png','wb').write(base64.b64decode(d.split(',')[1])); print('done',pv,flush=True)
        await b.close()
asyncio.run(main())
