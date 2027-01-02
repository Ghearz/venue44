# Draws the app icons, favicon and link preview from the kit's ORIGINAL stacked logo (src/main.svg), unchanged:
# Henry (Jan 2) said the original logo is not to be changed. It sits on the brand cream, where its own navy
# letters, gold brush and boxed 44 read as supplied. Needs Chrome and playwright-core.
# Run: python3 scripts/brand-rasters.py path/to/main.svg
import json, sys, subprocess
svg = open(sys.argv[1]).read()
svg = svg[svg.index('<svg'):]
CREAM = '#fcf8f0'
def tile(size, pad, radius=0, bg=True):
    inner = size - 2 * pad
    return (f'<div style="width:{size}px;height:{size}px;box-sizing:border-box;padding:{pad}px;display:flex;align-items:center;justify-content:center;'
            + (f'background:{CREAM};border-radius:{radius}px;' if bg else '') + f'"><div style="width:{inner}px">{svg}</div></div>')
jobs = [
  ('assets/icon.png', 1024, 1024, tile(1024, 120), False),
  ('assets/adaptive-icon.png', 1024, 1024, tile(1024, 250, bg=False), True),
  ('assets/favicon.png', 64, 64, tile(64, 3, 10), True),
  ('public/apple-touch-icon.png', 180, 180, tile(180, 20), False),
  ('public/icon-192.png', 192, 192, tile(192, 22), False),
  ('public/icon-512.png', 512, 512, tile(512, 60), False),
  ('public/og.jpg', 1200, 630, f'<div style="width:1200px;height:630px;background:{CREAM};display:flex;align-items:center;gap:70px;padding:0 100px;box-sizing:border-box"><div style="width:440px;flex:none">{svg}</div><div style="font:700 68px/1.08 Antonio;color:#202940;letter-spacing:-.01em">Plan the party.<br>Book the chairs.<br><span style="font:500 28px/1.6 Inter,Arial;color:#2f4a72;letter-spacing:0">Frisco and North Texas</span></div></div>', False),
]
font = "@font-face{font-family:Antonio;src:url(file:///home/user/venue44/public/exp/fonts/antonio.woff2)}@font-face{font-family:Inter;src:url(file:///home/user/venue44/public/exp/fonts/inter.woff2)}"
pages = []
for i, (out, w, h, body, transparent) in enumerate(jobs):
    open(f'/tmp/brand-{i}.html', 'w').write(f'<html><head><style>{font}html,body{{margin:0;background:transparent}}svg{{width:100%;height:auto;display:block}}</style></head><body>{body}</body></html>')
    pages.append([f'/tmp/brand-{i}.html', out, w, h, transparent])
open('/tmp/brand-jobs.json', 'w').write(json.dumps(pages))
open('/tmp/brand-render.mjs', 'w').write("""import { chromium } from '/home/user/venue44/node_modules/playwright-core/index.mjs';
import { readFileSync } from 'fs';
const jobs = JSON.parse(readFileSync('/tmp/brand-jobs.json', 'utf8'));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [html, out, w, h, transparent] of jobs) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto('file://' + html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: '/home/user/venue44/' + out, omitBackground: transparent, type: out.endsWith('.jpg') ? 'jpeg' : 'png', quality: out.endsWith('.jpg') ? 88 : undefined });
  await p.close(); console.log(out);
}
await b.close();""")
subprocess.run(['node', '/tmp/brand-render.mjs'], check=True)
