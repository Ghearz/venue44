// Runs the API on 3000 and the app on 8081. The app sends /api calls across (see metro.config.js).
import { spawn } from 'node:child_process';
import { cpSync } from 'node:fs';
cpSync('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', 'public/maplibre-worker.mjs');
const run = (a, env = {}) => spawn(process.execPath, a, { stdio: 'inherit', env: { ...process.env, ...env } });
const kids = [run(['node_modules/tsx/dist/cli.mjs', 'watch', 'server/node.ts'], { PORT: '3000' }), run(['node_modules/expo/bin/cli', 'start', '--web'], { EXPO_OFFLINE: '1' })];
process.on('SIGINT', () => kids.forEach((k) => k.kill()));
