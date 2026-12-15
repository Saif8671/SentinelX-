// Plain Node.js test server (no external packages)
// Port 3000: serves test pages, /trusted-submit, /analytics
// Port 9999: serves simulated attacker endpoints /evil-collect and /steal

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function drainBody(req, cb) {
  // Drain stream without storing or logging request body values
  req.on('data', () => {});
  req.on('end', cb);
}

const appServer = http.createServer((req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const urlPath = (req.url || '/').split('?')[0];
  console.log(`[port 3000] received request: ${req.method} ${urlPath}`);

  if (urlPath === '/trusted-submit' || urlPath === '/analytics') {
    return drainBody(req, () => {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('OK');
    });
  }

  const safeRel = urlPath === '/' ? 'page-a-hidden.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.join(ROOT, safeRel);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' };
    if (safeRel === 'csp-strict.html') {
      headers['Content-Security-Policy'] = "default-src 'self'; connect-src 'self'";
    }
    res.writeHead(200, headers);
    res.end(content);
  });
});

const attackerServer = http.createServer((req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const urlPath = (req.url || '/').split('?')[0];
  console.log(`[port 9999] received request: ${req.method} ${urlPath}`);

  if (urlPath === '/evil-collect' || urlPath === '/steal') {
    return drainBody(req, () => {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('received');
    });
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

appServer.listen(3000, () => {
  console.log('Test pages server listening on http://localhost:3000');
});

attackerServer.listen(9999, () => {
  console.log('Simulated third-party collector listening on http://localhost:9999');
});
