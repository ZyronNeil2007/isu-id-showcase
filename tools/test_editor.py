"""Editor: live redraw, validation, photo upload (valid / invalid / corrupt / huge), remove, confirmed reset."""
import asyncio, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from playwright.async_api import async_playwright
from testlib import serve, launch, watch, fixtures, out_dir, Results
srv, BASE = serve(); FX = fixtures(); OUT = out_dir(); R = Results()
HASH="""(id)=>{const c=document.querySelector('#'+id+' canvas');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s=0;for(let i=0;i<d.length;i+=61)s=(s*31+d[i])>>>0;return s}"""
async def main():
    async with async_playwright() as p:
        b=await launch(p)
        pg=await b.new_page(viewport={'width':1280,'height':800}); errs=[]; watch(pg,errs)
        await pg.goto(BASE+'/index.html?test=1'); await pg.wait_for_function('window.__isu && window.__isu.last',timeout=90000)
        y=await pg.evaluate("()=>{const S=__isu.sections;return S.frontback.top+0.7*(S.frontback.h-innerHeight)}")
        await pg.evaluate("y=>scrollTo(0,y)",y); await pg.wait_for_timeout(300); await pg.evaluate("y=>__isu.run(y,2)",y); await pg.wait_for_timeout(500)
        R.ok('editor panel visible', await pg.evaluate("getComputedStyle(document.getElementById('editor')).visibility")=='visible')
        h0=await pg.evaluate(HASH,'mFront'); hb0=await pg.evaluate(HASH,'mBack')
        await pg.fill('#f-name','Juan Dela Cruz'); await pg.wait_for_timeout(500)
        h1=await pg.evaluate(HASH,'mFront'); hb1=await pg.evaluate(HASH,'mBack')
        R.ok('typing name repaints front details card', h0!=h1); R.ok('back card untouched by front edit', hb0==hb1)
        await pg.fill('#f-contact','Maria Cruz'); await pg.wait_for_timeout(400)
        R.ok('typing contact repaints back card', hb1!=await pg.evaluate(HASH,'mBack'))
        R.ok('counter shows', (await pg.inner_text('#ct-name'))=='14/40', await pg.inner_text('#ct-name'))
        await pg.evaluate("y=>__isu.run(y,3)",y); await pg.wait_for_timeout(500)
        await pg.screenshot(path=str(OUT/'editor_typed.png'))
        # validation
        await pg.fill('#f-birth','13/45/2004'); await pg.wait_for_timeout(100)
        R.ok('bad birth date flagged', (await pg.get_attribute('#f-birth','aria-invalid'))=='true' and 'MM/DD/YYYY' in await pg.inner_text('#er-birth'))
        await pg.fill('#f-birth','03/14/2004'); R.ok('good birth date clears flag',(await pg.get_attribute('#f-birth','aria-invalid'))=='false')
        await pg.fill('#f-contactNo','abc'); R.ok('bad contact flagged',(await pg.get_attribute('#f-contactNo','aria-invalid'))=='true')
        await pg.fill('#f-contactNo','0917-123-4567'); R.ok('good contact ok',(await pg.get_attribute('#f-contactNo','aria-invalid'))=='false')
        # uploads
        async def up(f):
            await pg.set_input_files('#f-photo',str(FX/f)); await pg.wait_for_timeout(900)
            return (await pg.inner_text('#ph-err')).strip(), (await pg.inner_text('#ph-msg')).strip()
        e,m=await up('ok.jpg'); R.ok('jpg accepted', not e and 'ok.jpg' in m, m); R.ok('preview + remove shown', await pg.is_visible('#ph-prev') and await pg.is_visible('#ph-remove'))
        hp=await pg.evaluate(HASH,'mFront')
        e,m=await up('ok.png'); R.ok('png accepted', not e, m)
        e,m=await up('ok.webp'); R.ok('webp accepted', not e, m)
        e,m=await up('alpha.png'); R.ok('transparent png accepted', not e, m)
        ph_ok=await pg.evaluate(HASH,'mFront')
        e,m=await up('wide_big.jpg'); R.ok('6000x4000 accepted+resized', not e and 'resized' in m, m)
        dims=await pg.evaluate("(()=>{const p=__isu.editor.data.photo;return [p.width,p.height]})()"); R.ok('resized to <=900 square', dims[0]<=900 and dims[0]==dims[1], str(dims))
        after_big=await pg.evaluate(HASH,'mFront')
        for f,frag in [('tiny.png','at least'),('fake.png','JPEG, PNG'),('empty.jpg','empty'),('corrupt.png','could not be read'),('corrupt2.png','could not be read'),('trunc.jpg','could not be read'),('corrupt_mid.png','could not be read'),('toolarge.png','MB')]:
            e,m=await up(f); R.ok('rejects '+f, frag in e, e)
            R.ok('  photo unchanged after '+f, await pg.evaluate(HASH,'mFront')==after_big)
        e,m=await up('ok.jpg'); R.ok('valid upload works after errors; error cleared', not e)
        await pg.screenshot(path=str(OUT/'editor_photo.png'))
        await pg.click('#ph-remove'); await pg.wait_for_timeout(500)
        R.ok('remove hides preview, restores sample', not await pg.is_visible('#ph-prev') and await pg.evaluate("__isu.editor.data.photo")==None)
        # reset w/ confirmation
        await pg.fill('#f-address','Somewhere'); await pg.wait_for_timeout(200)
        await pg.click('#edReset'); await pg.wait_for_timeout(300)
        R.ok('confirm dialog opens', await pg.evaluate("document.getElementById('confirmDlg').open"))
        await pg.screenshot(path=str(OUT/'confirm.png'))
        await pg.click('#confirmDlg button[value=cancel]'); await pg.wait_for_timeout(200)
        R.ok('cancel keeps data', await pg.input_value('#f-address')=='Somewhere' and not await pg.evaluate("document.getElementById('confirmDlg').open"))
        await pg.click('#edReset'); await pg.wait_for_timeout(200); await pg.click('#confirmDlg button[value=ok]'); await pg.wait_for_timeout(500)
        R.ok('confirm clears fields', await pg.input_value('#f-address')=='' and await pg.input_value('#f-name')=='' and await pg.inner_text('#ct-name')=='0/40')
        R.ok('data back to defaults', await pg.evaluate("__isu.editor.data.name")=='STUDENT NAME')
        # Esc closes dialog = cancel
        await pg.fill('#f-name','X'); await pg.click('#edReset'); await pg.wait_for_timeout(200); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        R.ok('Esc cancels', await pg.input_value('#f-name')=='X')
        print('page errors:',errs); R.ok('no console/page errors', not errs)
        await b.close()
    srv.shutdown(); R.done()
asyncio.run(main())
