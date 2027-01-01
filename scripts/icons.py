"""Draws the app icon, favicon and link preview from the 44 mark in the logo. Run: python3 scripts/icons.py"""
from PIL import Image, ImageDraw
NAVY, BLUE, TAN, CREAM = '#202940', '#2F4A72', '#DAAD83', '#F1DDB5'
S = 4096
def mark(d, x, y, w):
    """The framed, sideways 44. Width w; height is 0.52 w."""
    h, t = w * .52, w * .036
    d.rectangle([x, y, x + w, y + h], outline=TAN, width=round(t))
    b, gw = w * .042, w * .375
    for gx in (x + w * .1, x + w * .525):
        top, base = y + h * .2, y + h * .68
        d.rectangle([gx, top, gx + b, base + b], fill=CREAM)
        d.rectangle([gx, base, gx + gw, base + b], fill=CREAM)
        cx = gx + gw * .8
        d.rectangle([cx, base - w * .06, cx + b, base + b + w * .06], fill=CREAM)
def icon(size, scale, bg=NAVY, arch=True):
    im = Image.new('RGBA', (S, S), bg or (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    w = S * scale; x = (S - w) / 2; y = (S - w * .52) / 2
    if arch:
        aw = w * .74; ax = (S - aw) / 2; top = y - w * .3
        d.pieslice([ax, top, ax + aw, top + aw], 180, 360, fill=BLUE); d.rectangle([ax, top + aw / 2, ax + aw, y + w * .52 + w * .12], fill=BLUE)
        d.rectangle([x, y, x + w, y + w * .52], fill=bg or NAVY)
    mark(d, x, y, w)
    return im.resize((size, size), Image.LANCZOS)
icon(1024, .7).convert('RGB').save('assets/icon.png')
icon(1024, .5, None).save('assets/adaptive-icon.png')
icon(64, .92, arch=False).convert('RGB').save('assets/favicon.png')
icon(180, .7).convert('RGB').save('public/apple-touch-icon.png')
icon(192, .7).convert('RGB').save('public/icon-192.png'); icon(512, .7).convert('RGB').save('public/icon-512.png')
og = Image.new('RGB', (1200, 630), NAVY); logo = Image.open('assets/logo-dark-bg.png').convert('RGBA'); logo = logo.resize((462, 363), Image.LANCZOS); og.paste(logo, (90, 133), logo)
g = Image.open('public/demo/garden.jpg').convert('RGB'); w, h = 470, 560; r = max(w / g.width, h / g.height); g = g.resize((round(g.width * r), round(g.height * r))); gx = (g.width - w) // 2; g = g.crop((gx, 0, gx + w, h))
m = Image.new('L', (w * 4, h * 4), 0); d = ImageDraw.Draw(m); d.ellipse([0, 0, w * 4, w * 4], fill=255); d.rectangle([0, w * 2, w * 4, h * 4], fill=255); og.paste(g, (650, 70), m.resize((w, h), Image.LANCZOS)); og.save('public/og.jpg', quality=86)
