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
digits = '<text x="4790" y="1700" text-anchor="middle" font-family="Antonio, Impact, sans-serif" font-weight="700" font-size="1420" letter-spacing="-20" fill="#202940">44</text>'
s = ET.tostring(e, encoding='unicode')
s = s.replace('</defs>', '<clipPath id="photofill">' + paths + '</clipPath></defs>')
s = s.replace('</svg>', digits + '<g clip-path="url(#photofill)" opacity=".47"><image href="/exp/media/wedding.webp" width="3300" height="2220" preserveAspectRatio="xMidYMid slice"/></g></svg>')
s = re.sub(r'\s+', ' ', s)
assert 'class="cls-3"' not in s and 'class="cls-4"' not in s
open('src/exp/logo.ts', 'w').write('// Made by scripts/exp-logo.py from the kit\'s vector logo (stand-in 44, see the script). Do not edit by hand.\nexport default ' + json.dumps(s) + ';\n')
print(len(s))
