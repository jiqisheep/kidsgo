// Local, dependency-free preview of the same API used by the hosted Worker.
import {createServer} from 'node:http';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {readFileSync, mkdirSync, writeFileSync, existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {extname, join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {ratingsAPI} from './worker.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.txt': 'text/plain'
};

export function openDatabase(file) {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(join(root, 'drizzle/0000_event_ratings.sql'), 'utf8'));
  // Match D1's two statement methods so validation and SQL have one source.
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        all: () => ({results: statement.all()}),
        bind: (...args) => ({
          run: () => statement.run(...args),
          all: () => ({results: statement.all(...args)})
        })
      };
    },
    close: () => db.close()
  };
}

export function localServer(db, adminKey) {
  const sessions = new Map();
  const key = Buffer.from(adminKey);
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (status, data = '') => {
      res.writeHead(status, {'Content-Type': 'application/json'});
      res.end(data ? JSON.stringify(data) : '');
    };
    try {
      const host = req.headers.host;
      if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) return send(403);
      const url = new URL(req.url, 'http://' + host);
      if (url.host !== host) return send(403);
      if (!url.pathname.startsWith('/api/')) {
        if (!['GET', 'HEAD'].includes(req.method)) return send(405);
        const path = url.pathname === '/' ? '/index.html' :
          url.pathname === '/admin' ? '/admin.html' : url.pathname;
        const type = types[extname(path)];
        if (!type || !/^\/(?:images\/(?:events\/)?)?[\w.-]+$/.test(path)) return send(404);
        const bytes = await readFile(join(root, '..', path));
        res.writeHead(200, {'Content-Type': type});
        return res.end(bytes);
      }

      let body = '';
      if (req.method !== 'GET') {
        if (req.headers.origin !== url.origin) return send(403);
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) return send(413);
        }
      }
      const session = req.headers.cookie?.match(/(?:^|; *)kidsgo_admin=([a-f0-9]+)/)?.[1];
      const cookie = 'Path=/api/admin; HttpOnly; SameSite=Strict';
      if (url.pathname === '/api/admin/session') {
        if (req.method === 'DELETE') {
          sessions.delete(session);
          res.setHeader('Set-Cookie', 'kidsgo_admin=; Max-Age=0; ' + cookie);
          return send(204);
        }
        if (req.method !== 'POST') return send(405);
        const supplied = Buffer.from(body);
        if (!key.length || supplied.length !== key.length || !timingSafeEqual(supplied, key)) return send(401);
        const id = randomBytes(32).toString('hex');
        for (const [token, end] of sessions) if (end <= Date.now()) sessions.delete(token);
        sessions.set(id, Date.now() + 8 * 3600000);
        res.setHeader('Set-Cookie', 'kidsgo_admin=' + id + '; Max-Age=28800; ' + cookie);
        return send(204);
      }
      const request = new Request(url, {method: req.method, headers: req.headers, body: body || undefined});
      const result = await ratingsAPI(request, db, sessions.get(session) > Date.now());
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(await result.text());
    } catch (error) {
      send(error.code === 'ENOENT' ? 404 : 500);
    }
  });
}

if (import.meta.main) {
  const dir = join(root, '.local');
  mkdirSync(dir, {recursive: true, mode: 0o700});
  const keyFile = join(dir, 'admin-key.txt');
  if (!existsSync(keyFile)) {
    writeFileSync(keyFile, randomBytes(18).toString('base64url') + '\n', {flag: 'wx', mode: 0o600});
  }
  const db = openDatabase(join(dir, 'ratings.sqlite'));
  const port = Number(process.env.PORT || 8128);
  localServer(db, readFileSync(keyFile, 'utf8').trim()).listen(port, '127.0.0.1', () => {
    console.log('KidsGo: http://127.0.0.1:' + port + '/');
    console.log('Admin key file: ' + keyFile);
  });
}
