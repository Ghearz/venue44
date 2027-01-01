const { getDefaultConfig } = require('expo/metro-config');
const http = require('node:http');
const config = getDefaultConfig(__dirname);
// In development the web app and the API run on two ports. Passing /api across keeps one origin, like production.
config.server = {
  ...config.server,
  enhanceMiddleware: (next) => (req, res, done) => {
    if (!req.url.startsWith('/api')) return next(req, res, done);
    const up = http.request({ host: '127.0.0.1', port: 3000, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { res.statusCode = 502; res.end('{"error":"The API is not running on port 3000"}'); });
    req.pipe(up);
  },
};
module.exports = config;
