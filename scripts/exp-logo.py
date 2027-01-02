# Makes src/exp/logo.ts from the kit's horizontal logo.
# Henry (Jan 2): the outlined 44 in a box reads as CAD and off brand. Until an official solid mark exists,
# the supplied "venue" lettering and gold brush stay exactly as drawn, the box and outlined digits are left out,
# and a plain solid 44 in the brand's title face (Antonio) sits on the brush. This is a STAND-IN, not a redesign.
# Run: python3 scripts/exp-logo.py path/to/horizontal.svg
import json, re, sys, xml.etree.ElementTree as ET
NS = '{http://www.w3.org/2000/svg}'
ET.register_namespace('', 'http://www.w3.org/2000/svg'); ET.register_namespace('xlink', 'http://www.w3.org/1999/xlink')
e = ET.parse(sys.argv[1]).getroot(); e.set('aria-hidden', 'true'); e.set('focusable', 'false')
art = e.find('.//*[@id="Art"]')[0]
brush, letters = art[0], art[1]
letters.set('id', 'letters')
def drop(parent):
    for x in list(parent):
        if x.get('class') in ('cls-3', 'cls-4'):
            parent.remove(x)
        else:
            drop(x)
drop(brush)
paths = ''.join(ET.tostring(x, encoding='unicode').replace('class=', 'data-class=') for x in letters)
def outline(text, cx, base, size, track, fill):
    """The digits as plain outlines from Antonio Bold, so the mark needs no font to show."""
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    f = instantiateVariableFont(TTFont('public/exp/fonts/antonio.woff2'), {'wght': 700})
    gs, cmap, k = f.getGlyphSet(), f.getBestCmap(), size / f['head'].unitsPerEm
    widths = [gs[cmap[ord(ch)]].width * k for ch in text]; total = sum(widths) + track * (len(text) - 1)
    x, pen = cx - total / 2, SVGPathPen(gs)
    for ch, w in zip(text, widths):
        gs[cmap[ord(ch)]].draw(TransformPen(pen, (k, 0, 0, -k, x, base))); x += w + track
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>'
digits = outline('44', 4800, 1660, 1150, -10, '#202940')
s = ET.tostring(e, encoding='unicode')
s = s.replace('</defs>', '<clipPath id="photofill">' + paths + '</clipPath></defs>')
s = s.replace('</svg>', digits + '<g clip-path="url(#photofill)" opacity=".47"><image href="/exp/media/wedding.webp" width="3300" height="2220" preserveAspectRatio="xMidYMid slice"/></g></svg>')
s = re.sub(r'\s+', ' ', s)
assert 'class="cls-3"' not in s and 'class="cls-4"' not in s
open('src/exp/logo.ts', 'w').write('// Made by scripts/exp-logo.py from the kit\'s vector logo (stand-in 44, see the script). Do not edit by hand.\nexport default ' + json.dumps(s) + ';\n')
print(len(s))
# Clean vector files for the ad and print: no photo, no script, the stand-in 44 as outlines.
plain = ET.tostring(e, encoding='unicode').replace('</svg>', digits + '</svg>')
plain = re.sub(r'\s+', ' ', plain).replace(' aria-hidden="true" focusable="false"', '')
import os; out = '/mnt/project-files/venue44-design-kit/'
if os.path.isdir(out):
    open(out + 'venue44-logo-standin.svg', 'w').write(plain)
    inv = plain.replace('.cls-2{fill:#daad83;}', '.cls-2{fill:#daad83;}').replace('stop-color="#202940"', 'stop-color="#fcf8f0"').replace('stop-color="#2f4a72"', 'stop-color="#f1ddb5"')
    open(out + 'venue44-logo-standin-inverse.svg', 'w').write(inv)
