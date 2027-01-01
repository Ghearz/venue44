// Draws the still frames that phones fade between, from the same shader the website runs live.
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
const out = process.argv[2] ?? 'assets', sizes = { tall: [430, 932, 2], ...(process.argv[3] ? { wide: [1440, 720, 1] } : {}) };
const { outputFiles: [f] } = await build({ entryPoints: ['src/brand/shimmer.ts'], bundle: true, format: 'iife', globalName: 'S', write: false });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage();
await page.addScriptTag({ content: f.text });
for (const [name, [w, h, dpr]] of Object.entries(sizes)) for (const [i, sec] of [[1, 4], [2, 9], [3, 14]]) {
  const b64 = await page.evaluate(([w, h, dpr, sec]) => {
    const { VERT, FRAG, lampAt } = window.S ?? S, c = document.createElement('canvas'); c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('webgl', { preserveDrawingBuffer: true }), p = g.createProgram();
    for (const [k, s] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]]) { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); g.attachShader(p, x); }
    g.linkProgram(p); g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'p'); g.vertexAttribPointer(g.getAttribLocation(p, 'p'), 2, g.FLOAT, false, 0, 0);
    const u = (n) => g.getUniformLocation(p, n); g.viewport(0, 0, c.width, c.height); g.uniform2f(u('size'), w, h); g.uniform1f(u('dpr'), dpr); g.uniform1f(u('t'), 0); g.uniform2f(u('lamp'), ...lampAt(sec)); g.drawArrays(g.TRIANGLES, 0, 3);
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  }, [w, h, dpr, sec]);
  writeFileSync(`${out}/shimmer-${name}-${i}.jpg`, Buffer.from(b64, 'base64'));
}
await browser.close();
