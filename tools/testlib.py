"""Shared helpers for the browser tests (Python + Playwright). Serves dist/ on a free local port and launches Chrome.
Environment: CHROME = path to a Chrome/Chromium binary (optional), ISU_OUT = where screenshots go (default: system temp)."""
import functools, http.server, os, pathlib, tempfile, threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
GL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-gl=angle']
NO_GL_ARGS = ['--disable-3d-apis', '--disable-gpu', '--disable-webgl', '--disable-webgl2']
IGNORE = ('ERR_TUNNEL', 'fonts.g', 'favicon')          # network noise from sandboxes: Google Fonts is optional, the icon is inline

class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    """-> (server, base_url) serving dist/ (run `npm run build` first)"""
    if not (ROOT / 'dist' / 'index.html').exists(): raise SystemExit('dist/index.html missing: run `npm run build` first')
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(_Quiet, directory=str(ROOT / 'dist')))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{srv.server_port}'

def launch(p, gl=True):
    return p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=GL_ARGS if gl else NO_GL_ARGS)

def out_dir():
    d = pathlib.Path(os.environ.get('ISU_OUT') or tempfile.gettempdir()) / 'isu-test'; d.mkdir(parents=True, exist_ok=True); return d

def watch(pg, errs):
    """collect page errors and console errors (minus known sandbox network noise)"""
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and not any(s in m.text for s in IGNORE) else None)

def fixtures():
    """image fixtures for the upload tests (needs Pillow)"""
    from PIL import Image, ImageDraw
    d = out_dir() / 'fx'; d.mkdir(exist_ok=True)
    def mk(name, size, fmt, color=(200, 80, 60)):
        im = Image.new('RGB', size, color); ImageDraw.Draw(im).ellipse((size[0] * .3, size[1] * .2, size[0] * .7, size[1] * .8), fill=(30, 60, 160)); im.save(d / name, fmt)
    mk('ok.jpg', (800, 600), 'JPEG'); mk('ok.png', (500, 500), 'PNG'); mk('ok.webp', (700, 900), 'WEBP'); mk('wide_big.jpg', (6000, 4000), 'JPEG', (40, 160, 90)); mk('tiny.png', (32, 32), 'PNG')
    Image.frombytes('RGB', (2400, 1500), os.urandom(2400 * 1500 * 3)).save(d / 'toolarge.png')            # > 10 MB
    (d / 'fake.png').write_text('this is not an image at all'); (d / 'empty.jpg').write_bytes(b'')
    png = (d / 'ok.png').read_bytes(); jpg = (d / 'ok.jpg').read_bytes()
    (d / 'corrupt.png').write_bytes(png[:200] + os.urandom(300)); (d / 'corrupt2.png').write_bytes(png[:8] + os.urandom(400))
    (d / 'corrupt_mid.png').write_bytes(png[:40] + os.urandom(len(png) - 40)); (d / 'trunc.jpg').write_bytes(jpg[:len(jpg) // 3])
    al = Image.new('RGBA', (400, 400), (0, 0, 0, 0)); ImageDraw.Draw(al).ellipse((50, 50, 350, 350), fill=(255, 0, 0, 255)); al.save(d / 'alpha.png')
    return d

class Results:
    def __init__(self): self.r = []
    def ok(self, name, cond, extra=''): self.r.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name, extra, flush=True)
    def done(self):
        print('\n%d/%d passed' % (sum(self.r), len(self.r))); raise SystemExit(0 if all(self.r) else 1)
