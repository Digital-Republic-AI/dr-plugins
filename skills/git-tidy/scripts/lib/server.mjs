import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { LOOPBACK_HOST, MAX_BATCH_IDS, MAX_BODY_BYTES, TOKEN_BYTES } from './constants.mjs';
import { audit } from './audit.mjs';
import { executeBatch, executeOption } from './actions.mjs';
import { renderPage } from './page.mjs';

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sameToken(given, expected) {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function startServer({ repo, base, lang, port = 0 }) {
  const token = randomBytes(TOKEN_BYTES).toString('hex');
  let queue = Promise.resolve();
  let origin = '';

  const hostAllowed = (req) => req.headers.host === new URL(origin).host;
  const originAllowed = (req) => !req.headers.origin || req.headers.origin === origin;

  const handlers = {
    'GET /': (req, res, url) => {
      if (!sameToken(url.searchParams.get('t'), token)) return json(res, 403, { error: 'Forbidden' });
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(renderPage({ token, lang }));
    },
    'GET /api/audit': async (req, res, url) => {
      const fetch = url.searchParams.get('fetch') === '1';
      json(res, 200, await audit({ repo, base, fetch }));
    },
    'POST /api/run': async (req, res) => {
      const body = JSON.parse(await readBody(req));
      const task = queue.then(() => executeOption({
        repo, base, findingId: String(body.id), optionKey: String(body.option), input: body.input,
      }));
      queue = task.catch(() => {});
      json(res, 200, await task);
    },
    'POST /api/run-batch': async (req, res) => {
      const body = JSON.parse(await readBody(req));
      if (!Array.isArray(body.ids) || body.ids.length > MAX_BATCH_IDS) throw new Error('Invalid batch.');
      const task = queue.then(() => executeBatch({ repo, base, optionKey: String(body.option), ids: body.ids.map(String) }));
      queue = task.catch(() => {});
      json(res, 200, await task);
    },
  };

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      if (!hostAllowed(req) || !originAllowed(req)) return json(res, 403, { error: 'Forbidden host' });
      const handler = handlers[`${req.method} ${url.pathname}`];
      if (!handler) return json(res, 404, { error: 'Not found' });
      if (url.pathname.startsWith('/api/') && !sameToken(req.headers['x-token'], token)) {
        return json(res, 403, { error: 'Forbidden' });
      }
      await handler(req, res, url);
    } catch (error) {
      console.error(`git-tidy: ${req.method} ${req.url} failed: ${error.stack ?? error}`);
      if (!res.headersSent) json(res, 500, { error: error.message });
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, LOOPBACK_HOST, () => {
      origin = `http://${LOOPBACK_HOST}:${server.address().port}`;
      resolve({ server, url: `${origin}/?t=${token}` });
    });
  });
}
