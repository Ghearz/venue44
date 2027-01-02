# Makes src/exp/logo.ts from the kit's original horizontal logo. Henry (Jan 2): the original logo is not to be
# changed, only animated. Every supplied contour, colour and the boxed 44 stay exactly as drawn; the only addition
# is the kit's photo inside the "venue" letters (a clip made from those same letter contours).
# Run: python3 scripts/exp-logo.py path/to/horizontal.svg
import json, re, sys, xml.etree.ElementTree as ET
ET.register_namespace('', 'http://www.w3.org/2000/svg'); ET.register_namespace('xlink', 'http://www.w3.org/1999/xlink')
e = ET.parse(sys.argv[1]).getroot(); e.set('aria-hidden', 'true'); e.set('focusable', 'false')
art = e.find('.//*[@id="Art"]')[0]
art[1].set('id', 'letters')
paths = ''.join(ET.tostring(x, encoding='unicode').replace('class=', 'data-class=') for x in art[1])
s = ET.tostring(e, encoding='unicode').replace('</defs>', '<clipPath id="photofill">' + paths + '</clipPath></defs>')
s = s.replace('</svg>', '<g clip-path="url(#photofill)" opacity=".47"><image href="/exp/media/wedding.webp" width="3300" height="2220" preserveAspectRatio="xMidYMid slice"/></g></svg>')
s = re.sub(r'\s+', ' ', s)
assert 'class="cls-3"' in s, 'the boxed 44 must stay'
open('src/exp/logo.ts', 'w').write('// Made by scripts/exp-logo.py from the kit\'s original vector logo, unchanged. Do not edit by hand.\nexport default ' + json.dumps(s) + ';\n')
print(len(s))
