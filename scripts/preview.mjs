// Turns a build into a self-contained preview folder that needs no server. Run "npm run build" first.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
rmSync('preview', { recursive: true, force: true }); mkdirSync('preview/db', { recursive: true });
const html = readFileSync('dist/web/index.html', 'utf8'), rel = (x) => '.' + x.replace('/_expo/', '/app/');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => rel(m[1])), css = [...html.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map((m) => rel(m[1]));
cpSync('dist/web/_expo', 'preview/app', { recursive: true }); cpSync('dist/web/demo', 'preview/demo', { recursive: true }); cpSync('dist/web/exp', 'preview/exp', { recursive: true });
for (const d of ['assets/assets', 'assets/node_modules/@expo-google-fonts']) cpSync(`dist/web/${d}`, `preview/${d.replace('node_modules/@expo-google-fonts', 'fonts')}`, { recursive: true });
const dir = 'preview/app/static/js/web';
for (const f of readdirSync(dir)) {
  let s = readFileSync(join(dir, f), 'utf8');
  s = s.replaceAll('/assets/node_modules/@expo-google-fonts/', '/assets/fonts/').replaceAll('"/_expo/', '"./app/').replaceAll('"/assets/', '"./assets/').replaceAll('"/demo/', '"./demo/').replaceAll('/exp/', './exp/').replace(/`\/demo\//g, '`./demo/')
    .replaceAll('window.location', 'window.__loc').replaceAll('window.history', 'window.__hist').replaceAll('location.pathname+location.search', '__loc.pathname+__loc.search');
  writeFileSync(join(dir, f), s);
}
for (const f of readdirSync('preview/app/static/css')) { const p = join('preview/app/static/css', f); writeFileSync(p, readFileSync(p, 'utf8').replaceAll('url(/exp/', 'url(./exp/')); }
const src = 'node_modules/@electric-sql/pglite/dist/', db = ['pglite.wasm', 'initdb.wasm', 'pglite.data'];
db.slice(0, 2).forEach((f) => cpSync(src + f, `preview/db/${f}`));
writeFileSync('preview/db/files.txt', gzipSync(readFileSync(src + db[2])).toString('base64')); // The preview host serves text but not .data files.
await build({ entryPoints: ['scripts/preview-boot.ts'], outfile: 'preview/boot.js', bundle: true, format: 'esm', platform: 'browser', target: 'es2022', loader: { '.sql': 'text' }, define: { 'process.env': '{}' }, plugins: [{ name: 'no-node', setup(b) { // The database library only touches these when it runs on a server.
  b.onResolve({ filter: /^(node:.*|fs|fs\/promises|path|url|util|stream|zlib|crypto|ws)$/ }, (a) => ({ path: a.path, namespace: 'empty' })); b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'module.exports = {}', loader: 'js' })); } }], logLevel: 'warning' });
// Sample photos come back from the in-page API as /demo/..., so point those at the folder too.
writeFileSync('preview/boot.js', readFileSync('preview/boot.js', 'utf8').replaceAll('`/demo/', '`./demo/'));
writeFileSync('preview/index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Venue 44 app preview</title>
<meta name="claude:search" content="A working preview of the Venue 44 event planning site in its new design: cream glass panels over event photography, with host, vendor and driver sides. Visitors build a dated event plan from four details, save it with an emailed sign-in code, add their own tasks and set a budget. Sample shops and test orders only.">
<meta name="viewport" content="width=device-width, initial-scale=1">
${css.map((c) => `<link rel="stylesheet" href="${c}">`).join('\n')}
<style>#door{position:fixed;inset:0;display:grid;place-content:center;justify-items:center;gap:24px;background:#202940;color:#F1DDB5;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}#door i{width:120px;height:160px;border:2px solid #DAAD83;border-bottom:0;border-radius:60px 60px 0 0;background:linear-gradient(#2F4A72,#121722)}</style></head>
<body data-scripts='${JSON.stringify(scripts)}' data-total="${readdirSync('preview/db').reduce((a, f) => a + statSync(`preview/db/${f}`).size, 0)}">
<div id="root"></div><div id="door"><i></i><span id="note" role="status">Opening the doors</span></div>
<script type="module" src="./boot.js"></script></body></html>`);
// Short flat names, because the preview host refuses some of the characters the build puts in file names.
const long = readdirSync('preview', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /^preview\/(app|assets)/.test(f.parentPath)).map((f) => join(f.parentPath, f.name));
const short = long.map((f, i) => `f${i}.${f.split('.').pop()}`);
for (const f of [...long.filter((f) => /\.(js|css)$/.test(f)), 'preview/index.html']) { let t = readFileSync(f, 'utf8'); long.forEach((n, i) => { t = t.replaceAll(n.replace('preview/', './'), './' + short[i]); }); writeFileSync(f, t); }
long.forEach((f, i) => cpSync(f, join('preview', short[i])));
rmSync('preview/app', { recursive: true }); rmSync('preview/assets', { recursive: true });
const all = readdirSync('preview', { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
console.log(`${all.length} files, ${(all.reduce((a, f) => a + statSync(join(f.parentPath, f.name)).size, 0) / 1e6).toFixed(1)} MB`);
