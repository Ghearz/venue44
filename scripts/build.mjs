// Makes everything the host needs in dist/: the web app in dist/web and one server file in dist/server.
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

rmSync('dist', { recursive: true, force: true });
execFileSync(process.execPath, ['node_modules/expo/bin/cli', 'export', '--platform', 'web', '--output-dir', 'dist/web'], { stdio: 'inherit', env: { ...process.env, EXPO_OFFLINE: '1', CI: '1', NODE_ENV: 'production' } });
// The map's helper script runs in its own thread, so it is served as a file of its own.
cpSync('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', 'dist/web/maplibre-worker.mjs');
await build({ entryPoints: ['server/node.ts'], outfile: 'dist/server/index.js', bundle: true, platform: 'node', target: 'node22', format: 'cjs', external: ['pg-native'], sourcemap: true, logLevel: 'info' });
cpSync('server/migrations', 'dist/server/migrations', { recursive: true });
console.log('Built. Start it with: npm start');
