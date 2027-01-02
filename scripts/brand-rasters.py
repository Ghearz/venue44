# Draws the stand-in logo's raster files (header, splash, word brush, app icons, favicon, link preview) from
# src/exp/logo.ts, so nothing on the site still shows the outlined, boxed 44. Needs Chrome and playwright-core.
# Run: python3 scripts/brand-rasters.py && node /tmp/brand-render.mjs
import json, re, xml.etree.ElementTree as ET
NS = '{http://www.w3.org/2000/svg}'
src = open('src/exp/logo.ts').read(); svg = json.loads(src[src.index('export default ') + 15:].strip().rstrip(';'))
root = ET.fromstring(svg)
letters = ''.join(re.findall(r'<path[^>]*data-class="cls-[15678]"[^>]*/>', svg))
letters = re.sub(r' data-class="[^"]*"', '', letters).replace('xmlns="http://www.w3.org/2000/svg" ', '')
brush = ''.join(re.findall(r'<path class="cls-2"[^>]*/>', svg)).replace(' class="cls-2"', '')
font = "@font-face{font-family:Antonio;src:url(file:///home/user/venue44/public/exp/fonts/antonio.woff2)}"
def mark(letter_fill, brush_fill, digit_fill, defs=''):
    """Stacked: 'venue' on top, the brush with a solid 44 under it (as in the kit's stacked logo)."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 300 3300 3000">{defs}'
            f'<g fill="{letter_fill}">{letters}</g>'
            f'<g transform="translate(-1900 1650) scale(.74)"><g fill="{brush_fill}">{brush}</g>'
            f'<text x="4800" y="1660" text-anchor="middle" font-family="Antonio" font-weight="700" font-size="1150" letter-spacing="-10" fill="{digit_fill}">44</text></g></svg>')
def wide(brush_fill, digit_fill):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="2700 0 4430 2221"><g fill="{brush_fill}">{brush}</g>'
            f'<text x="4800" y="1660" text-anchor="middle" font-family="Antonio" font-weight="700" font-size="1150" letter-spacing="-10" fill="{digit_fill}">44</text></svg>')
grad = lambda i, a, b: f'<defs><linearGradient id="{i}" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient></defs>'
def icon(size, scale, bg=True):
    """A big solid gold 44 on navy. No brush: at icon size it turned into noise, and navy digits vanished past it."""
    fs = size * scale
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}">' + (f'<rect width="{size}" height="{size}" fill="#202940"/>' if bg else '') +
            f'<text x="{size/2}" y="{size/2 + fs*0.43}" text-anchor="middle" font-family="Antonio" font-weight="700" font-size="{fs}" letter-spacing="{-fs*0.01}" fill="#daad83">44</text></svg>')
jobs = [
  ('assets/logo-dark-bg.png', 420, 330, mark('url(#g)', '#2f4a72', '#f1ddb5', grad('g', '#f1ddb5', '#daad83')), True),
  ('assets/logo-light-bg.png', 420, 330, mark('url(#g)', '#daad83', '#202940', grad('g', '#202940', '#2f4a72')), True),
  ('assets/look/brush-44.png', 1300, 655, wide('#daad83', '#202940'), True),
  ('assets/icon.png', 1024, 1024, icon(1024, .78), False),
  ('assets/adaptive-icon.png', 1024, 1024, icon(1024, .55, False), True),
  ('assets/favicon.png', 64, 64, '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="12" fill="#202940"/><text x="32" y="53" text-anchor="middle" font-family="Antonio" font-weight="700" font-size="58" letter-spacing="-1" fill="#daad83">44</text></svg>', False),
  ('public/apple-touch-icon.png', 180, 180, icon(180, .78), False),
  ('public/icon-192.png', 192, 192, icon(192, .78), False),
  ('public/icon-512.png', 512, 512, icon(512, .78), False),
  ('public/og.jpg', 1200, 630, '<div style="width:1200px;height:630px;background:#202940;display:flex;align-items:center;gap:60px;padding:0 90px;box-sizing:border-box"><div style="width:470px;height:430px">' + mark('url(#g)', '#2f4a72', '#f1ddb5', grad('g', '#f1ddb5', '#daad83')) + '</div><div style="font:600 64px/1.1 Antonio;color:#f1ddb5;letter-spacing:-.02em">Plan the party.<br>Book the chairs.<br><span style="font:500 26px/1.5 Inter,Arial;color:#fcf8f0;letter-spacing:0">Frisco and North Texas</span></div></div>', False),
]
pages = []
for i, (out, w, h, body, transparent) in enumerate(jobs):
    html = f'<html><head><style>{font}html,body{{margin:0;background:transparent}}svg{{width:{w}px;height:{h}px;display:block}}</style></head><body>{body}</body></html>'
    if out.endswith('og.jpg'): html = html.replace(f'svg{{width:{w}px;height:{h}px;display:block}}', 'svg{width:100%;height:100%;display:block}')
    open(f'/tmp/brand-{i}.html', 'w').write(html); pages.append([f'/tmp/brand-{i}.html', out, w, h, transparent])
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
