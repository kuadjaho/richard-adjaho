/* Site complet en local, livre d'or compris, sans compte ni base : npm run demo, puis http://localhost:4174
   Les messages sont gardés en mémoire tant que le programme tourne. Mot de passe d'administration : demo */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _setRedis } from '../lib/livre-or.js';
import { redisMemoire } from './memoire.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.ADMIN_PASSWORD ||= 'demo';
process.env.LIVRE_DELAI_MINUTES ??= '0.25';
process.env.LIVRE_MODERATEUR ??= 'la famille';
_setRedis(redisMemoire());
const routes = {
  '/api/livre-or': (await import('../api/livre-or.js')).default,
  '/api/livre-or-admin': (await import('../api/livre-or-admin.js')).default,
};
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.xml': 'application/xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};
const port = Number(process.env.PORT) || 4174;

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const route = routes[u.pathname];
  if (route) {
    let brut = '';
    for await (const c of req) brut += c;
    req.body = brut; req.query = Object.fromEntries(u.searchParams);
    res.status = c => { res.statusCode = c; return res; };
    res.json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); return res; };
    return route(req, res);
  }
  const p = u.pathname === '/' ? '/index.html' : u.pathname === '/admin' ? '/livre-or/admin.html' : u.pathname === '/livre-d-or' ? '/livre-d-or.html' : decodeURIComponent(u.pathname);
  const f = path.join(RACINE, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(RACINE + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('Introuvable'); }
  res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  fs.createReadStream(f).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Site local : http://localhost:${port}  (administration : /admin, mot de passe « ${process.env.ADMIN_PASSWORD} »)`));
