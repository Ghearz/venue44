# Makes src/exp/exp.css from the kit's src/style.css without changing a single value.
# Every rule is scoped to the .v44 root, so the kit's element styles never reach the older screens.
# Run: python3 scripts/exp-css.py path/to/style.css
import re, sys
css = open(sys.argv[1]).read()
css = css.replace('url(@FONT1)', "url(/exp/fonts/antonio.woff2) format('woff2');font-display:swap").replace('url(@FONT2)', "url(/exp/fonts/inter.woff2) format('woff2');font-display:swap")
ROOT_FLAGS = ('.start', '.still', '.sun')
def scope(sel):
    sel = sel.strip()
    if sel.startswith('body'): return '.v44' + sel[4:]
    if sel.startswith(':root'): return '.v44' + sel[5:]
    if sel.startswith(ROOT_FLAGS): return '.v44' + sel
    return '.v44 ' + sel
def walk(s):
    out, i = [], 0
    while i < len(s):
        j = s.find('{', i)
        if j < 0: out.append(s[i:]); break
        head = s[i:j].strip()
        # find the matching brace
        depth, k = 1, j + 1
        while depth:
            if s[k] == '{': depth += 1
            elif s[k] == '}': depth -= 1
            k += 1
        body = s[j + 1:k - 1]
        if head.startswith('@media') or head.startswith('@supports'): out.append(head + '{' + walk(body) + '}')
        elif head.startswith('@'): out.append(head + '{' + body + '}')
        else: out.append(','.join(scope(x) for x in head.split(',')) + '{' + body + '}')
        i = k
    return ''.join(out)
res = '/* Made by scripts/exp-css.py from the Venue 44 design kit (src/style.css). Do not edit by hand: put changes in additions.css. */\n' + walk(css)
open('src/exp/exp.css', 'w').write(res + '\n')
print(len(res))
